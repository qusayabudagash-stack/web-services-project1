// Trip Weather Planner

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL  = "https://api.open-meteo.com/v1/forecast";
const REVERSE_URL   = "https://api.bigdatacloud.net/data/reverse-geocode-client";

const cityInput   = document.getElementById("city");
const suggestions = document.getElementById("suggestions");
const unitBtn     = document.getElementById("unitBtn");
const recentDiv   = document.getElementById("recent");
const title       = document.getElementById("title");
const currentDiv  = document.getElementById("current");
const daysDiv     = document.getElementById("days");

let places = [];
let currentPlace = null;
let unit = "celsius";

showRecent();

// ----- Search -----

// Shows up to 5 matching cities while typing
async function showSuggestions() {
  let text = cityInput.value.trim();
  if (text.length < 2) return;

  try {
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

async function searchCity() {
  let city = cityInput.value.trim();

  if (city == "") {
    showMessage("Please enter a city");
    return;
  }

  // Use the suggestion if the user picked one
  let place = places.find(p => placeName(p) == city);

  if (!place) {
    try {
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

// ----- My location -----

function useMyLocation() {
  showMessage("Getting your location...");

  navigator.geolocation.getCurrentPosition(
    async function (position) {
      let lat = position.coords.latitude;
      let lon = position.coords.longitude;

      let place = { name: "Your location", latitude: lat, longitude: lon };

      // Get the city name from the coordinates
      try {
        let response = await fetch(REVERSE_URL + "?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=en");
        let data = await response.json();

        place.name    = data.city || data.locality || "Your location";
        place.admin1  = data.principalSubdivision;
        place.country = data.countryName;
      } catch (error) {
        // keep "Your location"
      }

      showWeather(place);
    },

    function () {
      showMessage("Could not get your location");
    },

    { timeout: 10000 }
  );
}

// ----- °C / °F button -----

function changeUnit() {
  if (unit == "celsius") {
    unit = "fahrenheit";
    unitBtn.innerText = "°F";
  } else {
    unit = "celsius";
    unitBtn.innerText = "°C";
  }

  if (currentPlace) {
    showWeather(currentPlace);
  }
}

// ----- Show the weather -----

async function showWeather(place) {
  currentPlace = place;
  showMessage("Loading...");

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

  title.innerText = placeName(place);

  let now = data.current;
  currentDiv.innerHTML =
    "<span class='big'>" + getEmoji(now.weather_code, now.is_day) + "</span>" +
    "<div>" +
      "<p><b>Now: " + now.temperature_2m + symbol + "</b></p>" +
      "<p>Wind: " + now.wind_speed_10m + " km/h</p>" +
    "</div>";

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

// ----- Helpers -----

// Good / Okay / Bad day for a trip
function getTripAdvice(maxTemp, rainChance) {
  // convert to °C first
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

// Weather code -> emoji (isDay: 1 = day, 0 = night)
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

function placeName(place) {
  let name = place.name;
  if (place.admin1)  name += ", " + place.admin1;
  if (place.country) name += ", " + place.country;
  return name;
}

function showMessage(text) {
  title.innerText = text;
  currentDiv.innerHTML = "";
  daysDiv.innerHTML = "";
}

// ----- Recent searches -----

function getRecent() {
  return JSON.parse(localStorage.getItem("recent")) || [];
}

// Keeps the last 5 cities, no duplicates
function saveRecent(place) {
  let recent = getRecent();
  recent = recent.filter(p => placeName(p) != placeName(place));
  recent.unshift(place);
  recent = recent.slice(0, 5);

  localStorage.setItem("recent", JSON.stringify(recent));
  showRecent();
}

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
