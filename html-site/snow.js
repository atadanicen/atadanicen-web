const SNOW_MONTHS = [11, 0, 1];
const COLUMN_WIDTH = 4;
const TAIL_DEPTH = 26;
const CARD_DEPTH = 30;
const FULL_RATIO = 0.8;
const BRUSH_RADIUS = 26;
const WIND_RADIUS = 110;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const randomBetween = (min, max) => min + Math.random() * (max - min);
const pickRandom = (items) => items[Math.floor(Math.random() * items.length)];
const wrap = (value, min, max) => min + ((((value - min) % (max - min)) + (max - min)) % (max - min));
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

function createSnowCap(parent, { left, surface, limits }) {
	const path = document.createElementNS(SVG_NAMESPACE, "path");
	path.setAttribute("class", "snow-cap");
	parent.append(path);
	const depths = surface.map(() => 0);
	const xOf = (column) => left + column * COLUMN_WIDTH;

	function draw() {
		const top = surface.map((y, i) => `${xOf(i)},${y - depths[i]}`);
		const bottom = surface.map((y, i) => `${xOf(i)},${y}`).reverse();
		path.setAttribute("d", sum(depths) > 1 ? `M${[...top, ...bottom].join(" L")} Z` : "");
	}

	function fill(ratio) {
		limits.forEach((limit, i) => (depths[i] = limit * ratio));
		draw();
	}

	function catchFlake({ x, y }, size) {
		const landed = Math.round((x - left) / COLUMN_WIDTH);
		if (!(landed in surface)) return false;
		const depthAtFlake = surface[landed] - y;
		if (depthAtFlake > depths[landed] || depthAtFlake < depths[landed] - 12) return false;
		depths.forEach((depth, i) => {
			depths[i] = Math.min(limits[i], depth + size * Math.exp(-(((i - landed) / 4) ** 2)));
		});
		draw();
		return true;
	}

	function release(isReleased = () => true) {
		const lumps = [];
		depths.forEach((depth, i) => {
			if (depth <= 2 || !isReleased(xOf(i), surface[i])) return;
			lumps.push({ x: xOf(i), y: surface[i] - depth / 2, size: depth });
			depths[i] = 0;
		});
		if (lumps.length) draw();
		return lumps;
	}

	return {
		fill,
		catchFlake,
		release,
		matrix: () => parent.getScreenCTM(),
		hasSnow: () => sum(depths) > sum(limits) * 0.1,
		isFull: () => sum(depths) > sum(limits) * FULL_RATIO,
		randomPoint: () => {
			const column = Math.floor(Math.random() * surface.length);
			return new DOMPoint(xOf(column), surface[column]);
		},
	};
}

function createTailCap(icen, tail) {
	const outline = icen.querySelector("#icen-tail");
	const length = outline.getTotalLength();
	const edge = Array.from({ length: 600 }, (_, i) => outline.getPointAtLength((length * i) / 600));
	const left = Math.min(...edge.map((point) => point.x));
	const surface = [];
	for (const { x, y } of edge) {
		const column = Math.round((x - left) / COLUMN_WIDTH);
		surface[column] = Math.min(surface[column] ?? Infinity, y);
	}
	const limits = surface.map((_, i) => TAIL_DEPTH * Math.sqrt(Math.sin((Math.PI * i) / (surface.length - 1))));
	return createSnowCap(tail, { left, surface, limits });
}

function createCardCap(card) {
	const svg = document.createElementNS(SVG_NAMESPACE, "svg");
	svg.setAttribute("class", "card-snow");
	svg.setAttribute("aria-hidden", "true");
	card.append(svg);

	const width = card.clientWidth;
	const radius = Math.min(parseFloat(getComputedStyle(card).borderTopLeftRadius), card.clientHeight / 2);
	const inset = radius * 0.4;
	const phase = randomBetween(0, 7);
	const surface = [];
	const limits = [];
	for (let x = inset; x <= width - inset; x += COLUMN_WIDTH) {
		const edgeDistance = Math.min(x, width - x);
		const cornerX = Math.max(0, radius - edgeDistance);
		const taper = Math.sqrt(Math.max(0, Math.min(1, (edgeDistance - inset) / 40)));
		const bumps = 0.7 + 0.2 * Math.sin(x / 31 + phase) + 0.1 * Math.sin(x / 13 + phase * 2);
		surface.push(radius - Math.sqrt(radius ** 2 - cornerX ** 2));
		limits.push(CARD_DEPTH * taper * bumps);
	}
	return { card, svg, ...createSnowCap(svg, { left: inset, surface, limits }) };
}

function startSnowfall(icen, tail, tailCap, createCardCaps) {
	const canvas = document.createElement("canvas");
	canvas.className = "snowfall";
	canvas.setAttribute("aria-hidden", "true");
	document.body.append(canvas);
	const context = canvas.getContext("2d");
	let cardCaps = createCardCaps();
	let clumps = [];
	let isShaking = false;
	let pageWidth = innerWidth;
	let lastTime = performance.now();
	let lastScroll = scrollY;
	let lastPointer;

	function resize() {
		canvas.width = innerWidth * devicePixelRatio;
		canvas.height = innerHeight * devicePixelRatio;
		context.scale(devicePixelRatio, devicePixelRatio);
		context.fillStyle = "#fff";
		context.strokeStyle = "#161616";
		if (innerWidth === pageWidth) return;
		pageWidth = innerWidth;
		cardCaps.forEach(({ svg }) => svg.remove());
		cardCaps = createCardCaps();
	}

	function pickTarget() {
		const roll = Math.random();
		if (tailCap && roll < 0.25) return tailCap;
		if (roll > 0.6) return undefined;
		return pickRandom(
			cardCaps.filter(({ card }) => {
				const { top } = card.getBoundingClientRect();
				return top > 0 && top < innerHeight;
			}),
		);
	}

	function createFlake(y) {
		const target = pickTarget();
		const size = randomBetween(1.5, 4.5);
		return {
			x: target ? target.randomPoint().matrixTransform(target.matrix()).x : randomBetween(0, innerWidth),
			y,
			size,
			target,
			speed: 35 + size * 18,
			phase: randomBetween(0, 7),
			windX: 0,
			windY: 0,
		};
	}

	function drawDot({ x, y, size }) {
		context.lineWidth = Math.min(2, size / 3);
		context.beginPath();
		context.arc(x, y, size, 0, Math.PI * 2);
		context.fill();
		context.stroke();
	}

	function throwLumps(cap, lumps, { minX, maxX, minY, maxY }) {
		const matrix = cap.matrix();
		for (const lump of lumps) {
			const { x, y } = new DOMPoint(lump.x, lump.y).matrixTransform(matrix);
			for (const ratio of [0.2, 0.35]) {
				clumps.push({
					x,
					y,
					size: Math.max(2, lump.size * matrix.a * ratio * randomBetween(0.6, 1.2)),
					speedX: randomBetween(minX, maxX),
					speedY: randomBetween(minY, maxY),
				});
			}
		}
	}

	async function shake() {
		if (isShaking || !tailCap.hasSnow()) return;
		isShaking = true;
		const rotations = (degrees) => degrees.map((degree) => ({ transform: `rotate(${degree}deg)` }));
		await tail.animate(rotations([0, -1.5, 1.5, -1.5, 1.5, -1.5, 1.5, -7]), 600).finished;
		throwLumps(tailCap, tailCap.release(), { minX: -260, maxX: 340, minY: -420, maxY: -80 });
		await tail.animate(rotations([-7, 11, -9, 8, -6, 4, -2, 0]), 750).finished;
		isShaking = false;
	}

	function brushCards(pointerX, pointerY, moveX) {
		for (const cap of cardCaps) {
			const { left, right, top } = cap.card.getBoundingClientRect();
			const isNearTop = Math.abs(pointerY - top) < 50 && pointerX > left - BRUSH_RADIUS && pointerX < right + BRUSH_RADIUS;
			if (!isNearTop) continue;
			const pointer = new DOMPoint(pointerX, pointerY).matrixTransform(cap.matrix().inverse());
			const lumps = cap.release((x, y) => Math.hypot(x - pointer.x, y - pointer.y) < BRUSH_RADIUS);
			const push = Math.max(-300, Math.min(300, moveX * 12));
			throwLumps(cap, lumps, { minX: push - 60, maxX: push + 60, minY: -200, maxY: -40 });
		}
	}

	function blowFlakes(pointerX, pointerY, moveX, moveY) {
		for (const flake of flakes) {
			const strength = 1 - Math.hypot(flake.x - pointerX, flake.y - pointerY) / WIND_RADIUS;
			if (strength <= 0) continue;
			flake.windX = Math.max(-400, Math.min(400, flake.windX + moveX * strength * 6));
			flake.windY = Math.max(-400, Math.min(400, flake.windY + moveY * strength * 6));
		}
	}

	function handlePointerMove({ clientX, clientY, pointerType }) {
		if (pointerType !== "mouse") return;
		if (lastPointer) {
			const moveX = clientX - lastPointer.x;
			blowFlakes(clientX, clientY, moveX, clientY - lastPointer.y);
			brushCards(clientX, clientY, moveX);
		}
		lastPointer = { x: clientX, y: clientY };
	}

	function knockCard({ target }) {
		const cap = cardCaps.find(({ card }) => card.contains(target));
		if (cap) throwLumps(cap, cap.release(), { minX: -120, maxX: 120, minY: -260, maxY: -60 });
	}

	function moveFlake(flake, time, seconds, scrolled) {
		const calm = Math.exp(-2.5 * seconds);
		flake.windX *= calm;
		flake.windY *= calm;
		flake.x += (Math.sin(time / 900 + flake.phase) * 12 + flake.windX) * seconds;
		flake.y += (flake.speed + flake.windY) * seconds - (scrolled * flake.size) / 4.5;
		if (scrolled) flake.y = wrap(flake.y, -20, innerHeight + 10);
	}

	function hasLanded({ x, y, size, target }) {
		if (!target || (target === tailCap && isShaking)) return false;
		return target.catchFlake(new DOMPoint(x, y).matrixTransform(target.matrix().inverse()), size * 1.1);
	}

	function frame(time) {
		const seconds = Math.min(0.05, (time - lastTime) / 1000);
		const scrolled = scrollY - lastScroll;
		lastTime = time;
		lastScroll = scrollY;
		context.clearRect(0, 0, innerWidth, innerHeight);

		flakes = flakes.map((flake) => {
			moveFlake(flake, time, seconds, scrolled);
			return hasLanded(flake) || flake.y > innerHeight + 10 ? createFlake(-10) : flake;
		});
		clumps = clumps.filter((clump) => {
			clump.speedY += 900 * seconds;
			clump.x += clump.speedX * seconds;
			clump.y += clump.speedY * seconds - scrolled;
			return clump.y < innerHeight + 20;
		});
		flakes.forEach(drawDot);
		clumps.forEach(drawDot);

		if (tailCap?.isFull()) shake();
		requestAnimationFrame(frame);
	}

	const isReadingPage = Boolean(document.querySelector(".journal"));
	const flakeCount = Math.min(90, Math.round(innerWidth / 14)) / (isReadingPage ? 4 : 1);
	let flakes = Array.from({ length: flakeCount }, () => createFlake(randomBetween(-innerHeight, 0)));
	resize();
	addEventListener("resize", resize);
	addEventListener("pointermove", handlePointerMove);
	addEventListener("click", knockCard);
	if (tailCap) icen.addEventListener("pointerenter", shake);
	requestAnimationFrame(frame);
}

if (SNOW_MONTHS.includes(new Date().getMonth())) {
	const icen = document.querySelector(".icen");
	const tail = icen?.querySelector(".icen-n");
	const tailCap = tail && createTailCap(icen, tail);
	const createCardCaps = () =>
		[...document.querySelectorAll(".nav, .intro, .tile, .card, .chips li, .contact, .entry")].map((card) => {
			const cap = createCardCap(card);
			cap.fill(reducedMotion.matches ? 1 : 0.6);
			return cap;
		});
	if (reducedMotion.matches) {
		tailCap?.fill(1);
		createCardCaps();
	} else {
		startSnowfall(icen, tail, tailCap, createCardCaps);
	}
}
