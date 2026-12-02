// ==========================================================
//  Trip Weather Planner - app.js
//  APIs:
//    1. Open-Meteo Geocoding API  -> city name to coordinates
//    2. Open-Meteo Forecast API   -> weather for coordinates
//    3. BigDataCloud API          -> coordinates to city name
// ==========================================================

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL  = "https://api.open-meteo.com/v1/forecast";
const REVERSE_URL   = "https://api.bigdatacloud.net/data/reverse-geocode-client";

// Elements on the page
const cityInput   = document.getElementById("city");
const suggestions = document.getElementById("suggestions");
const unitBtn     = document.getElementById("unitBtn");
const recentDiv   = document.getElementById("recent");
const title       = document.getElementById("title");
const currentDiv  = document.getElementById("current");
const daysDiv     = document.getElementById("days");

// App state
let places = [];          // cities from the suggestions list
let currentPlace = null;  // the place shown right now
let unit = "celsius";     // "celsius" or "fahrenheit"

// Show recent searches when the page opens
showRecent();


// ==========================================================
//  1. SEARCH (Geocoding API)
// ==========================================================

// Runs every time the user types: shows up to 5 matching cities
async function showSuggestions() {
  let text = cityInput.value.trim();
  if (text.length < 2) return;

  try {
    // GET /v1/search?name=...&count=5
    let response = await fetch(GEOCODING_URL + "?name=" + encodeURIComponent(text) + "&count=5");
    let data = await response.json();
    places = data.results || [];
  } catch (error) {
    places = [];
  }

  let options = "";
  for (let i = 0; i < places.length; i++) {
    options += "<option value=\"" + placeName(places[i]) + "\">";
  }
  suggestions.innerHTML = options;
}

// Runs when the user clicks Search
async function searchCity() {
  let city = cityInput.value.trim();

  if (city == "") {
    showMessage("Please enter a city");
    return;
  }

  // If the user picked a city from the suggestions, use it
  let place = places.find(p => placeName(p) == city);

  // Otherwise ask the Geocoding API for the first match
  if (!place) {
    try {
      // GET /v1/search?name=...&count=1
      let response = await fetch(GEOCODING_URL + "?name=" + encodeURIComponent(city) + "&count=1");
      let data = await response.json();

      if (!data.results) {
        showMessage("City not found");
        return;
      }
      place = data.results[0];
    } catch (error) {
      showMessage("Something went wrong, check your internet");
      return;
    }
  }

  saveRecent(place);
  showWeather(place);
}


// ==========================================================
//  2. MY LOCATION (browser GPS + BigDataCloud API)
// ==========================================================

function useMyLocation() {
  showMessage("Getting your location...");

  navigator.geolocation.getCurrentPosition(
    // Success: we got the coordinates
    async function (position) {
      let lat = position.coords.latitude;
      let lon = position.coords.longitude;

      let place = { name: "Your location", latitude: lat, longitude: lon };

      // Ask BigDataCloud for the city name of these coordinates
      try {
        let response = await fetch(REVERSE_URL + "?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=en");
        let data = await response.json();

        place.name    = data.city || data.locality || "Your location";
        place.admin1  = data.principalSubdivision;
        place.country = data.countryName;
      } catch (error) {
        // Keep "Your location" if this fails
      }

      showWeather(place);
    },

    // Error: location blocked or not available
    function () {
      showMessage("Could not get your location");
    },

    // Stop waiting after 10 seconds
    { timeout: 10000 }
  );
}


// ==========================================================
//  3. °C / °F BUTTON
// ==========================================================

function changeUnit() {
  if (unit == "celsius") {
    unit = "fahrenheit";
    unitBtn.innerText = "°F";
  } else {
    unit = "celsius";
    unitBtn.innerText = "°C";
  }

  // Same request again, only the temperature_unit parameter changes
  if (currentPlace) {
    showWeather(currentPlace);
  }
}


// ==========================================================
//  4. SHOW THE WEATHER (Forecast API)
// ==========================================================

async function showWeather(place) {
  currentPlace = place;
  showMessage("Loading...");

  // GET /v1/forecast with query parameters
  let url = FORECAST_URL +
    "?latitude=" + place.latitude +
    "&longitude=" + place.longitude +
    "&current=temperature_2m,wind_speed_10m,weather_code,is_day" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&temperature_unit=" + unit +
    "&timezone=auto";

  let data;
  try {
    let response = await fetch(url);
    data = await response.json();
  } catch (error) {
    showMessage("Something went wrong, check your internet");
    return;
  }

  let symbol = (unit == "celsius") ? "°C" : "°F";

  // City name
  title.innerText = placeName(place);

  // Weather right now
  let now = data.current;
  currentDiv.innerHTML =
    "<span class='big'>" + getEmoji(now.weather_code, now.is_day) + "</span>" +
    "<div>" +
      "<p><b>Now: " + now.temperature_2m + symbol + "</b></p>" +
      "<p>Wind: " + now.wind_speed_10m + " km/h</p>" +
    "</div>";

  // 7-day forecast
  let daily = data.daily;
  let html = "";

  for (let i = 0; i < 7; i++) {
    let max  = daily.temperature_2m_max[i];
    let min  = daily.temperature_2m_min[i];
    let rain = daily.precipitation_probability_max[i];
    let code = daily.weather_code[i];

    let advice = getTripAdvice(max, rain);

    html +=
      "<div class='day " + advice + "'>" +
        "<p><b>" + getDayName(daily.time[i], i) + "</b></p>" +
        "<p class='emoji'>" + getEmoji(code, 1) + "</p>" +
        "<p>" + Math.round(max) + symbol + " / " + Math.round(min) + symbol + "</p>" +
        "<p>Rain: " + rain + "%</p>" +
        "<p><b>" + advice + "</b></p>" +
      "</div>";
  }

  daysDiv.innerHTML = html;
}


// ==========================================================
//  5. HELPERS
// ==========================================================

// Good / Okay / Bad day for a trip
function getTripAdvice(maxTemp, rainChance) {
  // Our rule uses °C, so convert if the user picked °F
  if (unit == "fahrenheit") {
    maxTemp = (maxTemp - 32) * 5 / 9;
  }

  if (rainChance < 30 && maxTemp >= 15) return "Good";
  if (rainChance < 60) return "Okay";
  return "Bad";
}

// First day is "Today", the rest are day names like "Friday"
function getDayName(date, i) {
  if (i == 0) return "Today";
  let d = new Date(date + "T00:00");
  return d.toLocaleDateString("en", { weekday: "long" });
}

// Weather code from the API -> emoji (isDay: 1 = day, 0 = night)
function getEmoji(code, isDay) {
  if (code == 0 && isDay == 0) return "🌙";
  if (code <= 2 && isDay == 0) return "☁️🌙";
  if (code == 0)  return "☀️";
  if (code <= 2)  return "🌤️";
  if (code == 3)  return "☁️";
  if (code <= 48) return "🌫️";
  if (code <= 67) return "🌧️";
  if (code <= 77) return "❄️";
  if (code <= 82) return "🌧️";
  if (code <= 86) return "🌨️";
  return "⛈️";
}

// "Ramallah, West Bank, Palestine"
function placeName(place) {
  let name = place.name;
  if (place.admin1)  name += ", " + place.admin1;
  if (place.country) name += ", " + place.country;
  return name;
}

// Show a message in the title and clear the old results
function showMessage(text) {
  title.innerText = text;
  currentDiv.innerHTML = "";
  daysDiv.innerHTML = "";
}


// ==========================================================
//  6. RECENT SEARCHES (saved in the browser)
// ==========================================================

function getRecent() {
  return JSON.parse(localStorage.getItem("recent")) || [];
}

// Save a city at the start of the list (max 5, no duplicates)
function saveRecent(place) {
  let recent = getRecent();
  recent = recent.filter(p => placeName(p) != placeName(place));
  recent.unshift(place);
  recent = recent.slice(0, 5);

  localStorage.setItem("recent", JSON.stringify(recent));
  showRecent();
}

// Show the recent searches as buttons
function showRecent() {
  let recent = getRecent();
  if (recent.length == 0) return;

  let html = "Recent: ";
  for (let i = 0; i < recent.length; i++) {
    let label = recent[i].name;
    if (recent[i].country) label += ", " + recent[i].country;
    html += "<button class='recentBtn' onclick='openRecent(" + i + ")'>" + label + "</button>";
  }
  recentDiv.innerHTML = html;
}

function openRecent(i) {
  showWeather(getRecent()[i]);
}
