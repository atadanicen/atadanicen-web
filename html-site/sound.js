const soundToggles = [...document.querySelectorAll(".sound-toggle")];
const record = document.querySelector(".badge-round");
const recordText = record.querySelector('textPath[href="#circle"]');
const recordPlace = record.querySelector(".record-place");
const nowPlaying = document.querySelector(".now-playing");
const boardWindow = document.querySelector(".board-window");
const canHover = matchMedia("(hover: hover)").matches;
let audioContext;
let spotifyController;
let currentTrack = trackOf(record);
let isBoardInFocus = false;

function trackOf(element) {
	const { track, artist, title, label, vinyl, place } = element.dataset;
	return { uri: track, artist, title, label, vinyl, place };
}

function isSoundOn() {
	return soundToggles[0].getAttribute("aria-pressed") === "true";
}

function playPop(frequency) {
	audioContext ??= new AudioContext();
	// Safari leaves the context "suspended" or "interrupted" until resumed inside a user gesture.
	if (audioContext.state !== "running") audioContext.resume();
	const start = audioContext.currentTime + 0.01;
	const oscillator = audioContext.createOscillator();
	const gain = audioContext.createGain();
	oscillator.type = "triangle";
	oscillator.frequency.setValueAtTime(frequency, start);
	oscillator.frequency.exponentialRampToValueAtTime(frequency / 2, start + 0.09);
	gain.gain.setValueAtTime(0.2, start);
	gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
	oscillator.connect(gain).connect(audioContext.destination);
	oscillator.start(start);
	oscillator.stop(start + 0.12);
}

function showOnRecord(track) {
	recordText.textContent = `${track.artist} ✦ ${track.title} ✦ `.toUpperCase();
	recordPlace.textContent = track.place;
	record.style.setProperty("--record-label", `var(--${track.label})`);
	record.style.setProperty("--record-vinyl", track.vinyl);
	if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
		record.animate([{ scale: "1" }, { scale: "0.82" }, { scale: "1" }], { duration: 450, easing: "ease-in-out" });
	}
}

function loadSpotify() {
	window.onSpotifyIframeApiReady = (IFrameAPI) => {
		const options = { uri: currentTrack.uri, width: "100%", height: 80 };
		IFrameAPI.createController(document.getElementById("spotify-player"), options, (controller) => {
			spotifyController = controller;
			controller.addListener("ready", () => {
				if (isSoundOn()) controller.play();
			});
		});
	};
	const script = document.createElement("script");
	script.src = "https://open.spotify.com/embed/iframe-api/v1";
	script.async = true;
	document.body.append(script);
}

function loadTrack(track) {
	if (track.uri === currentTrack.uri) return;
	currentTrack = track;
	if (isSoundOn()) showOnRecord(track);
	spotifyController?.loadEntity(track.uri);
}

function setSound(isOn) {
	for (const toggle of soundToggles) toggle.setAttribute("aria-pressed", String(isOn));
	nowPlaying.inert = !isOn;
	playPop(isOn ? 880 : 440);
	if (isOn) {
		showOnRecord(currentTrack);
		spotifyController?.resume();
	} else {
		spotifyController?.pause();
	}
}

function centeredPhoto() {
	const middle = boardWindow.getBoundingClientRect().left + boardWindow.clientWidth / 2;
	const photos = [...boardWindow.querySelectorAll("figure[data-track]")];
	const distanceToMiddle = (photo) => {
		const box = photo.getBoundingClientRect();
		return Math.abs(box.left + box.width / 2 - middle);
	};
	return photos.reduce((closest, photo) => (distanceToMiddle(photo) < distanceToMiddle(closest) ? photo : closest));
}

function trackInFocus() {
	return trackOf(isBoardInFocus ? centeredPhoto() : record);
}

for (const toggle of soundToggles) {
	toggle.addEventListener("click", () => {
		setSound(!isSoundOn());
	});
}

boardWindow.addEventListener("click", (event) => {
	const photo = event.target.closest("figure[data-track]");
	if (!photo) return;
	photo.scrollIntoView({ inline: "center", block: "nearest" });
	loadTrack(trackOf(photo));
	if (!isSoundOn()) setSound(true);
});

document.addEventListener("click", (event) => {
	if (isSoundOn() && event.target.closest("a, button:not(.sound-toggle)")) playPop(520);
});

let boardScrollTimer;
boardWindow.addEventListener("scroll", () => {
	clearTimeout(boardScrollTimer);
	boardScrollTimer = setTimeout(() => {
		if (isBoardInFocus && (canHover || !isSoundOn())) loadTrack(trackOf(centeredPhoto()));
	}, 200);
});

let focusTimer;
function setBoardFocus(isFocused) {
	clearTimeout(focusTimer);
	focusTimer = setTimeout(() => {
		isBoardInFocus = isFocused;
		if (canHover || !isSoundOn()) loadTrack(trackInFocus());
	}, 500);
}

if (canHover) {
	const board = boardWindow.closest(".tile");
	board.addEventListener("pointerenter", () => setBoardFocus(true));
	board.addEventListener("pointerleave", () => setBoardFocus(false));
} else {
	new IntersectionObserver(([entry]) => setBoardFocus(entry.isIntersecting), {
		rootMargin: "-35% 0px -35% 0px",
	}).observe(boardWindow);
}

// Phones only allow play() during a tap, and loadEntity() rebuilds the Spotify player, dropping a play() sent meanwhile.
// So the song in focus is loaded ahead of time and a tap only has to resume() it.
loadSpotify();
