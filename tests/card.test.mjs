// The dashboard card against the integration: it reads sensor.baby_feeding_status, writes only through baby_feeding actions and follows the user's language.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';

const window = new Window({url: 'http://homeassistant.local:8123/dashboard-main/voeding'});
const RealDate = window.Date;
let now = '2026-11-14T14:00:00+01:00';
window.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return new RealDate(now).getTime(); }
};
window.HTMLElement.prototype.scrollIntoView = function () {};
window.eval(fs.readFileSync(new URL('../custom_components/baby_feeding/frontend/baby-feeding-card.js', import.meta.url), 'utf8'));
const Card = window.customElements.get('baby-feeding-card');

const feeds = [
  {uid: 'feed-old', summary: '55 ml', start: '2026-11-12T22:00:00+01:00'},
  {uid: 'feed-1', summary: '60 ml', start: '2026-11-14T09:30:47+01:00'},
  {uid: 'feed-2', summary: '70 ml', start: '2026-11-14T12:30:00+01:00'},
];
let status = {
  state: 'saved',
  attributes: {
    plan: {feed_id: 'feed-2', feed_start: '2026-11-14T12:30:00+01:00', due: '2026-11-14T15:30:00+01:00', alerted: false},
    open_start: null, standard_amount: 70, maximum_amount: null, night_custom_enabled: false, night_hours: 4,
    feeds: feeds.map(feed => ({id: feed.uid, start: feed.start, amount: Number(feed.summary.split(' ')[0])})),
  },
};
const calls = [];
let subscriptions = 0;
let reject = null;
let language = 'en';
let selectedLanguage = null;
const hass = () => ({
  config: {time_zone: 'Europe/Amsterdam', language},
  language: 'en',
  selectedLanguage,
  locale: {language: 'en'},
  states: {'sensor.baby_feeding_status': {entity_id: 'sensor.baby_feeding_status', ...structuredClone(status)}},
  connection: {subscribeEvents: async () => { subscriptions++; return () => {}; }},
  callApi: async () => feeds.map(feed => ({uid: feed.uid, summary: feed.summary, start: {dateTime: feed.start}, end: {dateTime: feed.start}})),
  callWS: async request => {
    if (request.type === 'get_states') return [{entity_id: 'sensor.baby_feeding_status', ...structuredClone(status)}];
    calls.push(structuredClone(request));
    if (reject) { const error = reject; reject = null; throw error; }
    if(request.service==='set_settings'&&'weight_grams' in request.service_data){
      status.attributes.weight_grams=request.service_data.weight_grams||null;
    }
    if(request.service==='delete_feed'){
      feeds.splice(feeds.findIndex(feed=>feed.uid===request.service_data.feed_id),1);
      status.attributes.feeds=status.attributes.feeds.filter(feed=>feed.id!==request.service_data.feed_id);
    }
    return {response: {plan_feed_id: 'feed-3', next_due: null, open_start: null}};
  },
});
const actions = () => calls.filter(call => call.type === 'call_service').map(call => [call.domain + '.' + call.service, call.service_data]);
const input = (card, id, value) => { card.$(id).value = String(value); card.$(id).dispatchEvent(new window.Event('input', {bubbles: true, composed: true})); };

const card = new Card();
card.setConfig({mode: 'main'});
window.document.body.append(card);
card.hass = hass();
await card._refreshAll();

// The clock and the saved view come from the plan in the status sensor.
assert.equal(card.$('countdown').textContent, '01:30:00');
assert.equal(card.$('deadline').textContent, 'at 15:30');
assert.equal(card.$('last-feed').textContent, 'Last bottle 12:30');
assert.equal(card.$('saved').hidden, false);
assert.match(card.$('saved-meta').textContent, /12:30 · 70 ml/);
assert.equal(card.$('today-total').textContent, '130 ml');
const dayHeader = card.shadowRoot.querySelector('.day-header');
const dailySummary = dayHeader.querySelector('.daily-summary');
assert.equal(dailySummary.contains(card.$('today-total')), true);
assert.equal(dailySummary.contains(card.$('goal-meter')), true);
assert.equal(dayHeader.contains(card.$('countdown')), true);
assert.equal(dayHeader.contains(card.$('week-total')), false);
assert.equal(dailySummary.hidden, false);
card.setConfig({mode: 'timer'});
assert.equal(dailySummary.hidden, true);
assert.equal(card.$('main').hidden, false);
card.setConfig({mode: 'main'});
assert.equal(dailySummary.hidden, false);
assert.equal(card.shadowRoot.querySelector('[data-i18n=next_bottle]').textContent, 'Next bottle');
assert.equal(subscriptions, 0, 'the card must not subscribe to custom events; non-admin users are refused');
assert.equal(card.$('history').hidden, true);
assert.match(card.shadowRoot.querySelector('[data-i18n=stats_help]').textContent, /in Diary/);
card.shadowRoot.querySelector('[data-action=mode-history]').click();
assert.equal(card.$('history').hidden, false);
assert.equal(card.$('history-list').querySelectorAll('button').length, 2);
card.shadowRoot.querySelector('[data-action=mode-main]').click();
assert.equal(card.$('history').hidden, true);
assert.equal(card.$('main').hidden, false);

// A new bottle opens through the integration and the form starts at the opened minute.
await card._startNew(false);
assert.deepEqual(actions().at(-1), ['baby_feeding.new_bottle', {}]);
status = {...status, state: 'open', attributes: {...status.attributes, open_start: '2026-11-14T14:00:00+01:00'}};
card.hass = hass();
assert.equal(card.$('current-form').hidden, false);
assert.equal(card.$('current-time').value, '14:00');
assert.equal(card.$('current-amount').value, '70');

// Saving sends the entered moment and amount; a refusal from the integration is shown and not reported as saved.
input(card, 'current-time', '14:05'); input(card, 'current-amount', 75);
reject = Object.assign(new Error('There is already a feed in this minute. Change that feed or choose the actual start time.'), {code: 'service_validation_error', translation_key: 'minute_taken'});
await card._saveCurrent();
assert.match(card.$('current-error').textContent, /already a feed in this minute/);
assert.doesNotMatch(card.$('notice').textContent, /Saved/);
await card._saveCurrent();
assert.deepEqual(actions().at(-1), ['baby_feeding.save_bottle', {start: '2026-11-14T13:05:00.000Z', amount: 75}]);
assert.match(card.$('notice').textContent, /Saved · 14:05 · 75 ml/);

// A bottle may be saved ahead; the preview says so first.
status = {...status, state: 'open'};
card.hass = hass();
input(card, 'current-time', '14:20');
assert.match(card.$('current-preview').textContent, /^Bottle is set 20 min ahead\. Next reminder at 17:20/);

// Changing only the amount keeps the exact stored start, including seconds.
const row = uid => card._mapEvents(feeds.map(feed => ({uid: feed.uid, summary: feed.summary, start: {dateTime: feed.start}, end: {dateTime: feed.start}}))).find(item => item.uid === uid);
card._openHistory(row('feed-1'));
card.$('edit-amount').value = '65';
await card._saveHistory();
assert.deepEqual(actions().at(-1), ['baby_feeding.update_feed', {feed_id: 'feed-1', start: '2026-11-14T09:30:47+01:00', amount: 65}]);

// Moving a feed sends the new minute.
card._openHistory(row('feed-1'));
card.$('edit-time').value = '09:40';
await card._saveHistory();
assert.deepEqual(actions().at(-1), ['baby_feeding.update_feed', {feed_id: 'feed-1', start: '2026-11-14T08:40:00.000Z', amount: 60}]);

// An earlier feed goes through add_earlier_feed.
card._openHistory(null);
card.$('edit-date').value = '2026-11-14'; card.$('edit-time').value = '11:00'; card.$('edit-amount').value = '40';
await card._saveHistory();
assert.deepEqual(actions().at(-1), ['baby_feeding.add_earlier_feed', {start: '2026-11-14T10:00:00.000Z', amount: 40}]);

// Settings are saved in one action and confirmed from the status sensor.
const settingsCard = new Card();
settingsCard.setConfig({mode: 'settings'});
window.document.body.append(settingsCard);
settingsCard.hass = hass();
input(settingsCard, 'standard-amount', 80); input(settingsCard, 'maximum-amount', 90);
settingsCard.$('night-toggle').click(); input(settingsCard, 'night-hours', 6); input(settingsCard, 'night-start', '22:00');
assert.match(settingsCard.$('night-help').textContent, /^From 22:00 to 07:00 the next reminder follows after 6 hours/);
status = {...status, attributes: {...status.attributes, standard_amount: 80, maximum_amount: 90, night_custom_enabled: true, night_hours: 6, night_starts_at: '22:00'}};
await settingsCard._saveSettings();
assert.deepEqual(actions().at(-1), ['baby_feeding.set_settings', {standard_amount: 80, maximum_amount: 90, night_custom_enabled: true, night_hours: 6, night_starts_at: '22:00'}]);
assert.equal(settingsCard.$('settings-status').textContent, 'Settings saved');
// With the night starting at 22:00 a ten o'clock bottle is a night bottle.
card.hass = hass();
input(card, 'current-date', '2026-11-14'); input(card, 'current-time', '22:00');
assert.match(card.$('current-preview').textContent, /Next reminder at 04:00 on 15-11-2026 · 6 hours after this bottle\./);
input(settingsCard, 'night-start', '12:00');
const refusedBefore = actions().length;
await settingsCard._saveSettings();
assert.equal(actions().length, refusedBefore);
assert.match(settingsCard.$('settings-error').textContent, /between 18:00 and 23:59/);

// After the reminder the clock says it is time.
now = '2026-11-14T15:31:00+01:00';
status = {...status, state: 'open', attributes: {...status.attributes, plan: {...status.attributes.plan, alerted: true}, open_start: '2026-11-14T15:30:00+01:00'}};
card.hass = hass();
assert.equal(card.$('countdown').textContent, 'Time for the bottle');
assert.equal(card.$('current-time').value, '15:30');

// A Home Assistant set to Dutch gets the Dutch card, whatever the browser language, including refusals reported by the integration.
language = 'nl';
card.hass = hass();
assert.equal(card.$('countdown').textContent, 'Tijd voor de fles');
assert.equal(card.$('last-feed').textContent, 'Laatste fles 12:30');
assert.equal(card.shadowRoot.querySelector('[data-i18n=next_bottle]').textContent, 'Volgende fles');
assert.equal(card.shadowRoot.querySelector('.nav').getAttribute('aria-label'), 'Voeding navigatie');
assert.equal(card._message({translation_key: 'minute_taken', message: 'There is already a feed in this minute.'}), 'Er staat al een voeding op deze minuut. Pas die voeding aan of kies de werkelijke begintijd.');
// A user who chose a language in their profile gets that language, also on a Home Assistant set to another one.
selectedLanguage = 'en';
card.hass = hass();
assert.equal(card.$('countdown').textContent, 'Time for the bottle');
selectedLanguage = null;
card.hass = hass();
assert.equal(card.$('countdown').textContent, 'Tijd voor de fles');
language = 'en';
selectedLanguage = 'nl';
card.hass = hass();
assert.equal(card.$('countdown').textContent, 'Tijd voor de fles');
selectedLanguage = null;
language = 'de';
card.hass = hass();
assert.equal(card.$('countdown').textContent, 'Time for the bottle', 'unknown languages fall back to English');

// Both morning transitions follow the saved setting. A pending bottle and a forecast never count as given.
language='nl'; selectedLanguage=null;
status.attributes.morning_start=null; status.attributes.daily_goal=null;
settingsCard.hass=hass();
input(settingsCard,'night-start','22:00');
input(settingsCard,'morning-start','08:00');
input(settingsCard,'daily-goal',7);
settingsCard.hass=hass();
assert.equal(settingsCard.$('morning-start').value,'08:00');
status.attributes.morning_start='08:00'; status.attributes.daily_goal=7;
await settingsCard._saveSettings();
assert.equal(actions().at(-1)[1].daily_goal,7);
assert.equal(actions().at(-1)[1].morning_start,'08:00');
assert.match(settingsCard.$('settings-status').textContent,/opgeslagen/);
// Morning start toggle can turn the fixed morning anchor off and back on without manually clearing the time field.
assert.equal(settingsCard.$('morning-toggle').getAttribute('aria-checked'),'true');
settingsCard.$('morning-toggle').click();
assert.equal(settingsCard.$('morning-toggle').getAttribute('aria-checked'),'false');
assert.equal(settingsCard.$('morning-start').disabled,true);
status.attributes.morning_start=null;
await settingsCard._saveSettings();
assert.equal(actions().at(-1)[1].morning_start,'');
settingsCard.$('morning-toggle').click();
assert.equal(settingsCard.$('morning-toggle').getAttribute('aria-checked'),'true');
assert.equal(settingsCard.$('morning-start').value,'08:00');
status.attributes.morning_start='08:00';
await settingsCard._saveSettings();
assert.equal(actions().at(-1)[1].morning_start,'08:00');
status.attributes.night_hours=5;
card.setConfig({mode:'main'});
status.attributes.feeds.push({id:'future',start:'2026-11-14T19:00:00+01:00',amount:70});
card.hass=hass();
assert.equal(card.$('goal-count').textContent,'Vandaag 2 van 7 voedingen gegeven');
assert.equal(card.$('goal-tally').textContent,'2 / 7');
assert.equal(card.$('goal-remaining').textContent,'Nog 5 flesjes');
const clockOf=stamp=>card._parts(stamp*1000).time;
for(const [given,due] of [['02:00','07:00'],['05:00','08:00'],['07:00','10:00'],['07:30','10:30'],['08:00','11:00'],['08:12','11:12']]){
  const epoch=Date.parse('2026-11-14T'+given+':00+01:00')/1000;
  assert.equal(clockOf(card._nextBottle(epoch).due),due);
}
status.attributes.plan={feed_id:'overnight',feed_start:'2026-11-14T23:00:00+01:00',due:'2026-11-15T04:00:00+01:00',alerted:false};
card.hass=hass();
assert.deepEqual(Array.from(card._forecastPlan().items.slice(0,3),item=>clockOf(item.epoch)),['04:00','08:00','11:00']);
assert.match(card.$('forecast-list').textContent,/Ochtendfles/);
card._preview('current-preview',{day:'2026-11-14',time:'05:00'});
assert.equal(card.$('current-preview').textContent,'Ochtendfles om 08:00.');
now='2026-11-14T19:00:00+01:00';card._tick();
assert.equal(card.$('goal-count').textContent,'Vandaag 3 van 7 voedingen gegeven');
assert.equal(card.$('goal-since').textContent,'Sinds 00:00');
// Daily totals and goal always follow the calendar day (00:00-23:59), even when morning_start is 08:00.
now='2026-11-15T00:00:00+01:00';card._tick();
assert.equal(card.$('goal-count').textContent,'Vandaag 0 van 7 voedingen gegeven');
status.attributes.feeds.push(
  {id:'early1',start:'2026-11-15T03:00:00+01:00',amount:115},
  {id:'early2',start:'2026-11-15T07:00:00+01:00',amount:115},
);
now='2026-11-15T08:00:00+01:00';card.hass=hass();card._tick();
assert.equal(card.$('goal-count').textContent,'Vandaag 2 van 7 voedingen gegeven');
status.attributes.feeds=status.attributes.feeds.filter(f=>!['early1','early2'].includes(f.id));
card.hass=hass();

// When no_night_feeds is enabled, a bottle at or after night_starts_at jumps directly to morning_start.
status.attributes.no_night_feeds=true;
status.attributes.night_starts_at='22:00';
status.attributes.morning_start='08:00';
card.hass=hass();
assert.equal(clockOf(card._nextBottle(Date.parse('2026-11-14T19:00:00+01:00')/1000).due),'22:00');
assert.equal(clockOf(card._nextBottle(Date.parse('2026-11-14T22:00:00+01:00')/1000).due),'08:00');
assert.equal(clockOf(card._nextBottle(Date.parse('2026-11-15T02:00:00+01:00')/1000).due),'08:00');
assert.match(card.$('timer-rhythm').textContent,/geen nacht/);
status.attributes.no_night_feeds=false;
status.attributes.morning_start=null;
card.hass=hass();

// Without morning_start, the rolling timetable supplies the number still expected by local midnight.
const localFeed = time => '2026-11-14T'+time+':00+01:00';
const setOutlook = ({given,anchor,due,goal=7}) => {
  status.attributes.feeds=given.map((start,index)=>({id:String(index),start,amount:75}));
  status.attributes.plan=anchor?{feed_id:'outlook',feed_start:anchor,due,alerted:false}:null;
  status.attributes.daily_goal=goal;
  card.hass=hass();
};
const overview = ['02:00','07:00','10:00','13:00'].map(localFeed);
now=localFeed('14:05');
setOutlook({given:overview,anchor:localFeed('13:00'),due:localFeed('16:00')});
assert.equal(card.$('outlook-total').textContent,'7 van 7 voedingen');
assert.equal(card.$('outlook-detail').textContent,'4 gegeven · 3 verwacht tot middernacht');
assert.equal(card.$('outlook-target').textContent,'Op schema');
status.attributes.daily_goal=8;card.hass=hass();
assert.equal(card.$('outlook-target').textContent,'1 onder het dagdoel');
status.attributes.daily_goal=6;card.hass=hass();
assert.equal(card.$('outlook-target').textContent,'1 boven het dagdoel');

// The ahead bottle itself and a slot already recorded for that minute count exactly once.
setOutlook({given:[...overview,localFeed('16:00'),localFeed('19:00')],anchor:localFeed('16:00'),due:localFeed('19:00')});
assert.equal(card.$('outlook-detail').textContent,'4 gegeven · 3 verwacht tot middernacht');
now=localFeed('16:01');card._tick();
assert.equal(card.$('outlook-detail').textContent,'5 gegeven · 2 verwacht tot middernacht');
status.attributes.feeds.shift();card.hass=hass();
assert.equal(card.$('outlook-total').textContent,'6 van 7 voedingen');

// No bottle at midnight belongs to the closing day.
now=localFeed('23:20');
setOutlook({given:[localFeed('21:00')],anchor:localFeed('21:00'),due:'2026-11-15T00:00:00+01:00',goal:null});
assert.equal(card.$('outlook-total').textContent,'1 voeding');
assert.equal(card.$('outlook-detail').textContent,'1 gegeven · 0 verwacht tot middernacht');
assert.equal(card.$('outlook-target').textContent,'');
now='2026-11-15T00:00:00+01:00';card._tick();
assert.match(card.$('outlook-detail').textContent,/^0 gegeven · [1-9]/);

// Even with morning_start set to 08:00, a check at 00:30 counts the new calendar day (00:00–23:59), while morning_start still anchors the daytime rhythm at 08:00.
status.attributes.morning_start='08:00';
now=localFeed('00:30');
setOutlook({given:['2026-11-13T20:00:00+01:00'],anchor:'2026-11-13T20:00:00+01:00',due:localFeed('01:00')});
assert.deepEqual(Array.from(card._forecastPlan().todayMinutes,m=>clockOf(m*60)),['01:00','06:00','08:00','11:00','14:00','17:00','20:00','23:00']);
assert.equal(card.$('outlook-total').textContent,'8 van 7 voedingen');
assert.equal(card.$('outlook-detail').textContent,'0 gegeven · 8 verwacht tot middernacht');

// No phantom feeds from a missed night. Start the estimate with one open bottle now.
status.attributes.morning_start=null;
now=localFeed('17:30');
setOutlook({given:[localFeed('09:30')],anchor:localFeed('09:30'),due:localFeed('12:30')});
assert.equal(card.$('outlook-detail').textContent,'1 gegeven · 3 verwacht tot middernacht');
assert.match(card.$('forecast-context').textContent,/open fles nu geven/);
assert.deepEqual(Array.from(card._forecastPlan().items.slice(0,3),item=>clockOf(item.epoch)),['12:30','20:30','23:30']);
selectedLanguage='en';card.hass=hass();
assert.equal(card.$('outlook-total').textContent,'4 of 7 feeds');
setOutlook({given:[],anchor:null});
assert.equal(card.$('today-outlook').hidden,true);

// A pending reminder from the previous date gets today's local date even while UTC is yesterday.
language='nl';selectedLanguage=null;
now='2026-11-15T00:03:00+01:00';
status.state='open';status.attributes.open_start='2026-11-14T23:30:00+01:00';
card.setConfig({mode:'main'});card.hass=hass();
assert.equal(card.$('current-date').value,'2026-11-15');
assert.equal(card.$('current-date').min,'2026-11-15');
assert.equal(card.$('current-time').value,'00:03');

// A clean screen rolls over automatically and a manually chosen old date never gets sent.
now='2026-11-16T00:02:00+01:00';card._tick();
assert.equal(card.$('current-date').value,'2026-11-16');
input(card,'current-date','2026-11-15');
let before=actions().length;
await card._saveCurrent();
assert.equal(actions().length,before);
assert.match(card.$('current-error').textContent,/Kies vandaag/);
assert.equal(card.$('use-today').hidden,false);
card.$('use-today').click();
assert.equal(card.$('current-date').value,'2026-11-16');
assert.equal(card.$('use-today').hidden,true);

// Adding from Today starts on today's date, even after browsing a historical date.
card._changeDay('2026-11-12');
card.setConfig({mode:'main'});
card._openHistory(null);
assert.equal(card.$('edit-date').value,'2026-11-16');
assert.equal(card.$('delete-trigger').hidden,true);
card._openHistory(null);
assert.equal(card.$('edit-date').value,'2026-11-12');

// Deleting requires confirmation and targets the saved historical record and its exact stored details.
await card._refreshAll();
const original=card._dayRows.find(feed=>feed.uid==='feed-old');
card._openHistory(original);
assert.equal(card.$('delete-trigger').hidden,false);
assert.equal(card.$('delete-confirm').hidden,true);
card.$('delete-trigger').click();
assert.match(card.$('delete-details').textContent,/12 november 2026 om 22:00 · 55 cc/);
card.$('keep-feed').click();
await card._deleteFeed();
assert.equal(actions().length,before);
card.$('delete-trigger').click();
reject=Object.assign(new Error('This feed has changed.'),{translation_key:'feed_changed'});
await card._deleteFeed();
assert.match(card.$('edit-error').textContent,/opnieuw/);
assert.equal(card.$('history-editor').hidden,false);
await card._deleteFeed();
assert.deepEqual(actions().at(-1),['baby_feeding.delete_feed',{
  feed_id:'feed-old',expected_start:'2026-11-12T22:00:00+01:00',expected_amount:55,
}]);
assert.equal(card.$('history-editor').hidden,true);
assert.equal(card.$('history-list').textContent.includes('55 cc'),false);
assert.equal(card.$('notice').textContent,'Voeding verwijderd');

// A rolling 24-hour count crosses midnight, excludes the lower boundary and skips scheduled bottles.
now='2026-11-16T08:30:00+01:00';
status.attributes.feeds=[
  {id:'on-boundary',start:'2026-11-15T08:30:00+01:00',amount:40},
  {id:'last-night',start:'2026-11-15T23:10:00+01:00',amount:60},
  {id:'this-morning',start:'2026-11-16T08:30:00+01:00',amount:80},
  {id:'future',start:'2026-11-16T10:00:00+01:00',amount:100},
];
card.setConfig({mode:'main'});card.hass=hass();
assert.equal(card.$('rolling-intake').textContent,'140 cc · 2 flesjes');
assert.equal(card.$('weight-estimate').hidden,true);
card.$('weight-settings').click();
assert.equal(card.$('settings').hidden,false);

// The shared weight uses whole grams. Other settings saves omit the weight.
input(settingsCard,'body-weight','4255');settingsCard.hass=hass();
assert.equal(settingsCard.$('body-weight').value,'4255');
await settingsCard._saveSettings();
assert.equal(actions().at(-1)[1].weight_grams,4255);
assert.match(settingsCard.$('settings-status').textContent,/opgeslagen/);
card.hass=hass();
assert.equal(card.$('volume-estimate').textContent,'± 638 cc');
assert.equal(card.$('weight-factor').textContent,'4.255 g × 150 ml per 1.000 g');
assert.equal(card.$('bottle-volume').textContent,'± 91 cc gemiddeld per fles');
assert.equal(card.$('bottle-volume-basis').textContent,'Bij 7 voedingen per 24 uur');
const actionsBeforeExample=actions().length;
input(card,'example-bottles',6);
assert.equal(card.$('bottle-volume').textContent,'± 106 cc gemiddeld per fles');
assert.equal(card.$('goal-tally').textContent,'1 / 7');
assert.equal(actions().length,actionsBeforeExample);
status.attributes.daily_goal=1;card.hass=hass();
assert.equal(card.$('goal-remaining').textContent,'Dagdoel gehaald');
assert.equal(card.$('bottle-volume').textContent,'± 106 cc gemiddeld per fles');
status.attributes.daily_goal=null;card.hass=hass();
assert.equal(card.$('goal-progress').hidden,true);
assert.equal(card.$('per-bottle-estimate').hidden,false);
assert.equal(card.$('bottle-volume-basis').textContent,'Bij 6 voedingen per 24 uur');
input(card,'example-bottles','');
assert.equal(card.$('example-invalid').hidden,false);
assert.equal(card.$('per-bottle-estimate').hidden,true);
input(card,'example-bottles',7);
status.attributes.daily_goal=7;card.hass=hass();

input(settingsCard,'body-weight','-1');
const beforeInvalidWeight=actions().length;
await settingsCard._saveSettings();
assert.equal(actions().length,beforeInvalidWeight);
assert.match(settingsCard.$('settings-error').textContent,/gewicht/);
input(settingsCard,'body-weight','');await settingsCard._saveSettings();
assert.equal(actions().at(-1)[1].weight_grams,0);
card.hass=hass();
assert.equal(card.$('weight-estimate').hidden,true);

// The diary summary follows the selected date and only includes feeds already given.
feeds.push(...status.attributes.feeds.slice(1).map(feed=>({uid:feed.id,summary:feed.amount+' ml',start:feed.start})));
card._changeDay('2026-11-16');await card._refreshAll();
assert.equal(card.$('history-intake-value').textContent,'80 cc · 1 flesje');
card._changeDay('2026-11-15');await card._refreshAll();
assert.equal(card.$('history-intake-value').textContent,'60 cc · 1 flesje');

assert.ok(actions().every(([name]) => name.startsWith('baby_feeding.')), 'the card only writes through the integration');
card.remove(); settingsCard.remove();
await window.happyDOM.cancelAsync(); await window.close();
console.log('Card PASS: reads the status sensor, writes only through baby_feeding actions, English with a Dutch translation.');
