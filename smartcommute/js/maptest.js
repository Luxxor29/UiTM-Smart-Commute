// Google calls this when it has finished loading
async function initMap() {
  const { Map } = await google.maps.importLibrary("maps");
  const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");

  const fskm = { lat: 3.0697, lng: 101.5037 }; // put your copied numbers here

  const map = new Map(document.getElementById("map"), {
    center: fskm,
    zoom: 17,
    mapId: "DEMO_MAP_ID" // Google's test ID, markers need one
  });

  new AdvancedMarkerElement({
    map: map,        // which map to put it on
    position: fskm,  // where
    title: "FSKM"    // shows when you hover over it
  });
}

// Get the key from Python, then load Google Maps with it
async function start() {
  const answer = await fetch("/maps-key");
  const { key } = await answer.json();
  const tag = document.createElement("script");
  tag.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=initMap`;
  document.head.appendChild(tag);
}
start();