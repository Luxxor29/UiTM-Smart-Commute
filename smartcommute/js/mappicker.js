// The map in the admin form. Click it to fill the Latitude and Longitude boxes.
const latBox = document.getElementById('form-lat');
const lngBox = document.getElementById('form-lng');
const pickerNote = document.getElementById('picker-note');
const CAMPUS = { lat: 3.0710, lng: 101.5010 }; // where the map starts when a record has no position

let pickerMap, pickerPin;
let pickerReady; // set the first time the form opens, so Google is loaded only once

// Get the key from Python, then load Google Maps with it (same as maptest.js)
async function loadGoogleMaps() {
  const answer = await fetch('/maps-key');
  const { key } = await answer.json();
  await new Promise((resolve, reject) => {
    window.googleMapsLoaded = resolve; // Google calls this when it has finished loading
    const tag = document.createElement('script');
    tag.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=googleMapsLoaded`;
    tag.onerror = reject;
    document.head.appendChild(tag);
  });
}

async function startPicker() {
  await loadGoogleMaps();
  const { Map } = await google.maps.importLibrary('maps');
  const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');

  pickerMap = new Map(document.getElementById('picker-map'), {
    center: CAMPUS,
    zoom: 16,
    mapId: 'DEMO_MAP_ID',
    streetViewControl: false,
    clickableIcons: false // clicking a shop or building picks the spot instead of opening its details
  });
  pickerPin = new AdvancedMarkerElement({});

  // Click the map: fill the boxes, then move the pin
  pickerMap.addListener('click', (event) => {
    latBox.value = event.latLng.lat().toFixed(6);
    lngBox.value = event.latLng.lng().toFixed(6);
    movePin();
  });

  // Type or paste in the boxes: move the pin and the map
  for (const box of [latBox, lngBox]) {
    box.addEventListener('input', () => {
      movePin();
      if (pickerPin.map) pickerMap.panTo(pickerPin.position);
    });
  }
}

// Puts the pin where the boxes say, or hides it if they are empty or not finished
function movePin() {
  const lat = Number(latBox.value), lng = Number(lngBox.value);
  const isInMalaysia = lat >= 0.5 && lat <= 7.5 && lng >= 99 && lng <= 120;
  if (isInMalaysia) pickerPin.position = { lat, lng };
  pickerPin.map = isInMalaysia ? pickerMap : null;
}

// admin.html calls this each time the form opens
async function openMapPicker() {
  try {
    pickerReady ??= startPicker();
    await pickerReady;
    movePin();
    pickerMap.setCenter(pickerPin.map ? pickerPin.position : CAMPUS);
    pickerMap.setZoom(16);
  } catch {
    mapFailed();
  }
}

// The boxes still work without the map
function mapFailed() {
  document.getElementById('picker-map').classList.add('hidden');
  pickerNote.textContent = 'The map could not load. You can still type or paste the coordinates.';
}
window.gm_authFailure = mapFailed; // Google calls this when it refuses the key
