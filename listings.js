'use strict';
/* Sample venue and experience packages, shown as "sample listings" until real partners are onboarded.
   Names are invented. Replace this file (or move it to the database) when partners sign up. */
const OCCASIONS = ['Reunion', 'Birthday', 'Office party', "Friends' meetup", 'Family function', 'Group trip'];
const CITIES = ['Delhi NCR', 'Gurugram', 'Noida', 'Bengaluru', 'Mumbai', 'Rishikesh'];
const L = [
  ['rooftop-hkv', 'Venue', 'Rooftop', 'The Terrace Club rooftop', 'Delhi NCR', 'Hauz Khas', 900, 20, 80, ['Reunion', 'Birthday', "Friends' meetup"], ['3-course buffet', '2 mocktails', 'DJ till 11 pm', 'Private section'], 'Open-air rooftop with a private section for groups, sunset views and a DJ console.'],
  ['banquet-rajouri', 'Venue', 'Banquet', 'Saffron Hall banquet', 'Delhi NCR', 'Rajouri Garden', 750, 40, 200, ['Reunion', 'Family function', 'Office party'], ['Veg and non-veg buffet', 'Stage and mic', 'Kids play area', 'Valet parking'], 'Air-conditioned hall built for big batches, with a stage for speeches and a kids corner.'],
  ['farm-chattarpur', 'Venue', 'Farmhouse', 'Green Acres farm stay', 'Delhi NCR', 'Chhatarpur', 1400, 25, 120, ['Reunion', 'Birthday', 'Family function'], ['Day access 11 am–7 pm', 'Pool', 'Lawn games', 'Lunch + high tea'], 'Full-day farmhouse with a pool, lawns and games: a favourite for reunions with families.'],
  ['cafe-cp', 'Venue', 'Café', 'Brew & Banter café', 'Delhi NCR', 'Connaught Place', 650, 10, 40, ["Friends' meetup", 'Birthday', 'Reunion'], ['Set menu', 'Unlimited coffee and tea', 'Board games', 'Reserved tables'], 'Cosy café with reserved long tables and board games, good for smaller batches.'],
  ['karaoke-cyber', 'Experience', 'Activity', 'Karaoke lounge night', 'Gurugram', 'Cyber Hub', 1100, 8, 40, ["Friends' meetup", 'Birthday', 'Office party'], ['Private karaoke room', '3 hours', 'Snack platters', '1 drink each'], 'Private soundproof rooms with a huge Bollywood and English song library.'],
  ['bowling-gurgaon', 'Experience', 'Activity', 'Bowling and arcade bash', 'Gurugram', 'Sector 29', 950, 10, 60, ['Office party', 'Birthday', "Friends' meetup"], ['2 bowling games', 'Arcade credits', 'Pizza and drinks', 'Team scoreboard'], 'Bowling lanes, arcade games and a party area for team outings and birthdays.'],
  ['resort-manesar', 'Venue', 'Resort', 'Aravali Hills day resort', 'Gurugram', 'Manesar', 1800, 30, 150, ['Office party', 'Reunion', 'Family function'], ['Welcome drink', 'Lunch buffet', 'Pool and activities', 'Conference room'], 'Day-out resort with team-building activities, a pool and a lunch buffet.'],
  ['magic-noida', 'Experience', 'Entertainment', 'Magic and comedy show add-on', 'Noida', 'Any venue', 300, 20, 200, ['Birthday', 'Family function', 'Reunion'], ['45-minute show', 'Audience games', 'Kids friendly'], 'A performer who comes to your venue: close-up magic and clean comedy for all ages.'],
  ['brewery-blr', 'Venue', 'Brewery', 'Hop Street brewery', 'Bengaluru', 'Indiranagar', 1200, 15, 70, ["Friends' meetup", 'Reunion', 'Office party'], ['Tasting flight', 'Bar bites', 'Reserved deck', 'Live music Fri–Sat'], 'Microbrewery with a reserved deck and live music on weekends.'],
  ['trek-nandi', 'Experience', 'Outdoor', 'Sunrise trek to Nandi Hills', 'Bengaluru', 'Nandi Hills', 1500, 10, 50, ['Group trip', "Friends' meetup", 'Office party'], ['AC bus pick-up', 'Guide', 'Breakfast', 'Photos'], 'Early-morning group trek with transport and breakfast at the top.'],
  ['cruise-mumbai', 'Experience', 'Cruise', 'Harbour sunset cruise', 'Mumbai', 'Gateway of India', 2200, 15, 60, ['Birthday', 'Reunion', "Friends' meetup"], ['2-hour cruise', 'Dinner buffet', 'DJ on deck', 'Private charter option'], 'Sunset cruise around the harbour with dinner and music on deck.'],
  ['rafting-rishikesh', 'Experience', 'Adventure', 'Rafting and riverside camp', 'Rishikesh', 'Shivpuri', 2800, 8, 60, ['Group trip', "Friends' meetup", 'Office party'], ['16 km rafting', 'Tents for one night', 'Bonfire', 'All meals'], 'Weekend rafting with a riverside camp, bonfire and meals included.']
].map(([id, kind, category, title, city, area, priceFrom, groupMin, groupMax, occasions, includes, blurb]) => ({ id, kind, category, title, city, area, priceFrom, groupMin, groupMax, occasions, includes, blurb, sample: true }));

const find = id => L.find(x => x.id === id) || null;
function search({ city, occasion, q } = {}) {
  q = String(q || '').toLowerCase();
  return L.filter(x => (!city || x.city === city) && (!occasion || x.occasions.includes(occasion)) &&
    (!q || (x.title + ' ' + x.area + ' ' + x.category + ' ' + x.city).toLowerCase().includes(q)));
}
module.exports = { OCCASIONS, CITIES, LISTINGS: L, find, search };
