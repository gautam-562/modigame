"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/**
 * ACP Chase — real 3D endless runner (Three.js), built to match the
 * reference game: Monster ACP chases the runner from behind. He starts
 * behind the camera; when the runner touches an obstacle, ACP lunges in
 * close behind them and the hit voice plays. 3 lives, then the caught
 * cinematic. Voices in /public/audio, sprites in /public/sprites.
 */
export default function Game({ character, onBack }) {
  const mountRef = useRef(null);
  const damageRef = useRef(null);
  const apiRef = useRef({});
  const [phase, setPhase] = useState("ready"); // ready | playing | caught | over
  const [hud, setHud] = useState({ score: 0, coins: 0, lives: 3 });
  const isSunny = character === "sunny";
  const runnerName = isSunny ? "Sunny Leone" : "Modiji";

  useEffect(() => {
    const mount = mountRef.current;
    const LANE_WIDTH = 4.5;
    const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];
    const PLAYER_BASE_Y = isSunny ? 2.4 : 2.9; // Modi sprite has more cell margin
    const BASE_SPEED = 45;

    let phaseNow = "ready";
    let score = 0, coins = 0, lives = 3;
    let distance = 0, speed = 0;
    let laneIndex = 1, targetX = 0;
    let yVel = 0, jumping = false;
    const GRAVITY = -75, JUMP_FORCE = 28;
    let hitTimer = 0, blinkT = 0;
    let targetMonsterZ = 22, monsterZ = 22;
    let nextObstacle = 80, nextCoin = 60, nextEnv = 30;
    let caughtAt = 0, animTime = 0, hudT = 0;
    let obstacles = [], coinList = [], envList = [];
    let destroyed = false, raf = 0;

    const SOUNDS = {
      start: new Audio("/audio/start.mp3"),
      jump: new Audio("/audio/jump.mp3"),
      hit1: new Audio("/audio/hit1.mp3"),
      hit2: new Audio("/audio/hit2.mp3"),
      hit3: new Audio("/audio/hit3.mp3"),
    };
    Object.values(SOUNDS).forEach((a) => { a.preload = "auto"; });
    let currentHit = null;
    function playVoice(name, isHit) {
      try {
        if (isHit && currentHit) { currentHit.pause(); currentHit.currentTime = 0; }
        const a = SOUNDS[name];
        a.pause(); a.currentTime = 0;
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
        if (isHit) currentHit = a;
      } catch (e) {}
    }
    function coinDing() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ac = coinDing.ac || (coinDing.ac = new AC());
        if (ac.state === "suspended") ac.resume();
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(1568, ac.currentTime);
        o.frequency.setValueAtTime(2093, ac.currentTime + 0.06);
        g.gain.setValueAtTime(0.07, ac.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.16);
        o.connect(g).connect(ac.destination);
        o.start(); o.stop(ac.currentTime + 0.18);
      } catch (e) {}
    }

    function pushHud() {
      setHud({ score: Math.floor(score), coins, lives });
    }
    function setPhaseBoth(p) { phaseNow = p; setPhase(p); }

    // ---------- renderer / scene ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 60, 400);
    const camera = new THREE.PerspectiveCamera(55, 1.6, 0.1, 800);
    camera.position.set(0, 10, 21);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(100, 200, 50);
    sun.castShadow = true;
    sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 100; sun.shadow.camera.bottom = -40;
    sun.shadow.camera.far = 300;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    function resize() {
      const w = mount.clientWidth || 820;
      const h = mount.clientHeight || 500;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // ---------- textures ----------
    function stoneTexture() {
      const c = document.createElement("canvas"); c.width = c.height = 512;
      const x = c.getContext("2d");
      x.fillStyle = "#8d9aa3"; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        x.fillStyle = "#90a4ae";
        x.beginPath(); x.roundRect(i * 64 + 4, j * 64 + 4, 56, 56, 4); x.fill();
        x.fillStyle = "#cfd8dc";
        x.beginPath(); x.roundRect(i * 64 + 6, j * 64 + 6, 52, 52, 3); x.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 100);
      return t;
    }
    function brickTexture() {
      const c = document.createElement("canvas"); c.width = c.height = 512;
      const x = c.getContext("2d");
      x.fillStyle = "#8a3324"; x.fillRect(0, 0, 512, 512);
      for (let j = 0; j < 16; j++) for (let i = 0; i < 9; i++) {
        const off = j % 2 ? 32 : 0;
        x.fillStyle = "#b7410e";
        x.beginPath(); x.roundRect(i * 64 - off, j * 32 + 2, 60, 28, 2); x.fill();
        x.fillStyle = "#d35400";
        x.beginPath(); x.roundRect(i * 64 - off + 2, j * 32 + 4, 56, 24, 2); x.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    }
    const texLoader = new THREE.TextureLoader();
    function spriteTexture(url) {
      const t = texLoader.load(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / 4, 1 / 4);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    function animateSprite(tex) {
      const f = Math.floor(animTime * 2) % 15;
      tex.offset.x = (f % 4) / 4;
      tex.offset.y = (3 - Math.floor(f / 4)) / 4;
    }

    const matStone = new THREE.MeshLambertMaterial({ map: stoneTexture(), color: 0xdddddd });
    const matRuin = new THREE.MeshStandardMaterial({ color: 0xbdc3c7, roughness: 1 });
    const matBrick = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 });
    const matRock = new THREE.MeshStandardMaterial({ color: 0x7f8c8d, roughness: 1, flatShading: true });
    const matWood = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.9 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.25, roughness: 0.3, emissive: 0x8a6400, emissiveIntensity: 0.55 });
    const matLeaves = new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 1 });
    const matMountain = new THREE.MeshStandardMaterial({ color: 0x2ecc71, roughness: 1, flatShading: true });
    const matGround = new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 1 });
    const matCloud = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });

    const geoMountain = new THREE.ConeGeometry(1, 1, 5);
    const geoCloud = new THREE.SphereGeometry(1, 8, 8);
    const geoTemple = [new THREE.BoxGeometry(60, 10, 60), new THREE.BoxGeometry(45, 10, 45), new THREE.BoxGeometry(30, 10, 30)];
    const geoTrunk = new THREE.CylinderGeometry(1, 1.5, 12, 6);
    const geoLeaves = new THREE.ConeGeometry(7, 18, 6);
    const geoBrickObs = new THREE.BoxGeometry(LANE_WIDTH - 0.2, 3.5, 1.5);
    const geoRockObs = new THREE.DodecahedronGeometry(1.5, 0);
    const geoCoin = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16);
    const geoShadow = new THREE.CircleGeometry(1, 16);
    const matShadow = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 });

    // ---------- world ----------
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), matGround);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.5;
    ground.receiveShadow = true;
    scene.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(LANE_WIDTH * 3 + 2, 800), matStone);
    road.rotation.x = -Math.PI / 2; road.position.z = -300;
    road.receiveShadow = true;
    scene.add(road);

    // player (runner sprite, seen from behind)
    const playerTex = spriteTexture(isSunny ? "/sprites/sunny-runn.webp" : "/sprites/modi-runn.webp");
    const playerGroup = new THREE.Group();
    const pTorso = new THREE.Mesh(
      new THREE.PlaneGeometry(isSunny ? 6.2 : 7.6, isSunny ? 7.4 : 9.0),
      new THREE.MeshStandardMaterial({ map: playerTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })
    );
    pTorso.position.y = PLAYER_BASE_Y;
    const pShadow = new THREE.Mesh(geoShadow, matShadow);
    pShadow.scale.set(0.7, 0.7, 1);
    pShadow.rotation.x = -Math.PI / 2; pShadow.position.y = 0.05;
    const caughtTex = spriteTexture(isSunny ? "/sprites/sunny-caught.webp" : "/sprites/acp-caught.webp");
    const caughtMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 8.6),
      new THREE.MeshStandardMaterial({ map: caughtTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })
    );
    caughtMesh.position.y = PLAYER_BASE_Y + 1.4;
    caughtMesh.visible = false;
    playerGroup.add(pTorso, pShadow, caughtMesh);
    scene.add(playerGroup);

    // Monster ACP (black suit, running behind)
    const monsterTex = spriteTexture("/sprites/acp-runn.webp");
    const monsterGroup = new THREE.Group();
    const mTorso = new THREE.Mesh(
      new THREE.PlaneGeometry(6.9, 8.1),
      new THREE.MeshStandardMaterial({ map: monsterTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })
    );
    mTorso.position.y = PLAYER_BASE_Y + 0.3;
    const mShadow = new THREE.Mesh(geoShadow, matShadow);
    mShadow.scale.set(0.8, 0.8, 1);
    mShadow.rotation.x = -Math.PI / 2; mShadow.position.y = 0.05;
    monsterGroup.add(mTorso, mShadow);
    monsterGroup.position.set(0, 0, monsterZ);
    scene.add(monsterGroup);

    function spawnMountain(z) {
      const m = new THREE.Mesh(geoMountain, matMountain);
      const radius = 80 + Math.random() * 120;
      const height = 150 + Math.random() * 200;
      m.scale.set(radius, height, radius);
      m.position.set((Math.random() > 0.5 ? 1 : -1) * (radius + 80 + Math.random() * 150), height / 2 - 20, z);
      m.rotation.y = Math.random() * Math.PI;
      scene.add(m); envList.push(m);
    }
    function spawnCloud(z) {
      const cloud = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(geoCloud, matCloud);
        const sc = 15 + Math.random() * 15;
        s.scale.set(sc, sc, sc);
        s.position.set((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 30);
        cloud.add(s);
      }
      cloud.position.set((Math.random() - 0.5) * 400, 120 + Math.random() * 80, z);
      scene.add(cloud); envList.push(cloud);
    }
    function spawnTemple(z) {
      const temple = new THREE.Group();
      geoTemple.forEach((g, i) => {
        const b = new THREE.Mesh(g, matRuin);
        b.position.y = 5 + i * 10;
        b.castShadow = b.receiveShadow = true;
        temple.add(b);
      });
      temple.position.set((Math.random() > 0.5 ? 1 : -1) * (80 + Math.random() * 50), 0, z);
      temple.rotation.y = (Math.random() - 0.5) * 0.4;
      scene.add(temple); envList.push(temple);
    }
    function spawnTree(z, xOff) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(geoTrunk, matWood);
      trunk.position.y = 6; trunk.castShadow = trunk.receiveShadow = true;
      const leaves = new THREE.Mesh(geoLeaves, matLeaves);
      leaves.position.y = 18; leaves.castShadow = true;
      tree.add(trunk, leaves);
      tree.position.set(xOff, 0, z);
      tree.rotation.z = (Math.random() - 0.5) * 0.15;
      scene.add(tree); envList.push(tree);
    }
    function spawnEnvironment(z) {
      for (let i = 0; i < 3; i++) {
        spawnTree(z + Math.random() * 20 - 10, -15 - Math.random() * 42);
        spawnTree(z + Math.random() * 20 - 10, 15 + Math.random() * 42);
      }
      if (Math.random() > 0.4) spawnMountain(z - Math.random() * 50);
      if (Math.random() > 0.6) spawnTemple(z - Math.random() * 50);
      if (Math.random() > 0.3) spawnCloud(z - Math.random() * 50);
    }
    function spawnObstacle(z) {
      const type = Math.floor(Math.random() * 2); // 0 brick wall, 1 boulder
      const lane = Math.floor(Math.random() * 3);
      const group = new THREE.Group();
      let mesh;
      if (type === 0) {
        mesh = new THREE.Mesh(geoBrickObs, matBrick);
        mesh.position.y = 1.75;
      } else {
        mesh = new THREE.Mesh(geoRockObs, matRock);
        mesh.scale.set(1, 0.8, 1);
        mesh.position.y = 1.0;
        mesh.rotation.set(Math.random(), Math.random(), Math.random());
      }
      mesh.castShadow = true;
      group.add(mesh);
      group.position.set(LANES[lane], 0, z);
      scene.add(group);
      obstacles.push({ mesh: group, type, lane });
    }
    function spawnCoins(z) {
      const lane = Math.floor(Math.random() * 3);
      const count = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        const coin = new THREE.Mesh(geoCoin, matGold);
        coin.rotation.x = Math.PI / 2;
        coin.position.set(LANES[lane], 1.2, z - i * 3.5);
        coin.castShadow = true;
        scene.add(coin);
        coinList.push(coin);
      }
    }
    for (let z = 0; z > -500; z -= 30) spawnEnvironment(z);

    // ---------- game logic (same as reference) ----------
    function resetGame() {
      obstacles.forEach((o) => scene.remove(o.mesh)); obstacles = [];
      coinList.forEach((c) => scene.remove(c)); coinList = [];
      envList.forEach((e) => scene.remove(e)); envList = [];
      score = 0; coins = 0; lives = 3; distance = 0; speed = BASE_SPEED;
      nextObstacle = 80; nextCoin = 60; nextEnv = 30;
      laneIndex = 1; targetX = LANES[1];
      playerGroup.position.set(targetX, 0, 0);
      pTorso.position.y = PLAYER_BASE_Y;
      pTorso.visible = true; pShadow.visible = true;
      pShadow.scale.set(0.7, 0.7, 1);
      monsterGroup.visible = true;
      caughtMesh.visible = false;
      yVel = 0; jumping = false; hitTimer = 0;
      targetMonsterZ = 22; monsterZ = 22;
      monsterGroup.position.set(targetX, 0, monsterZ);
      camera.position.set(0, 10, 21);
      for (let z = 0; z > -500; z -= 30) spawnEnvironment(z);
      pushHud();
    }
    function start() {
      resetGame();
      setPhaseBoth("playing");
      playVoice("start", true);
    }
    function moveLeft() {
      if (phaseNow !== "playing") return;
      if (laneIndex > 0) { laneIndex--; targetX = LANES[laneIndex]; }
    }
    function moveRight() {
      if (phaseNow !== "playing") return;
      if (laneIndex < 2) { laneIndex++; targetX = LANES[laneIndex]; }
    }
    function jump() {
      if (phaseNow !== "playing") return;
      if (!jumping) { playVoice("jump"); jumping = true; yVel = JUMP_FORCE; }
    }
    function fastFall() {
      if (phaseNow === "playing" && jumping) yVel = -150;
    }

    function handleHit() {
      if (hitTimer > 0) return;
      hitTimer = 2.0;
      lives--;
      pushHud();
      // ACP voice the moment the runner touches an obstacle
      if (lives === 2) playVoice("hit1", true);
      else if (lives === 1) playVoice("hit2", true);
      else if (lives <= 0) playVoice("hit3", true);
      if (damageRef.current) {
        damageRef.current.classList.add("damage-active");
        setTimeout(() => damageRef.current && damageRef.current.classList.remove("damage-active"), 300);
      }
      if (lives > 0) {
        // ACP lunges in close behind the runner and stays there
        targetMonsterZ = 5.5;
        blinkT = 2.0;
      } else {
        setPhaseBoth("caught");
        caughtAt = performance.now();
        targetMonsterZ = 0;
        pTorso.visible = false;
        pShadow.visible = false;
        monsterGroup.visible = false;
        caughtMesh.visible = true;
        playerGroup.position.z -= 4;
        setTimeout(() => { if (!destroyed) { pushHud(); setPhaseBoth("over"); } }, 4700);
      }
    }

    function checkCollisions() {
      if (hitTimer > 0) return;
      const px = playerGroup.position.x;
      const py = pTorso.position.y; // player box: 2 wide, 4 tall, 1.2 deep
      for (const o of obstacles) {
        const oz = o.mesh.position.z;
        if (oz > 5 || oz < -3) continue;
        const halfW = o.type === 0 ? (LANE_WIDTH - 0.2) / 2 - 0.3 : 1.2;
        const top = o.type === 0 ? 3.5 - 0.3 : 2.2 - 0.3;
        const depth = o.type === 0 ? 0.75 : 1.2;
        if (
          Math.abs(px - o.mesh.position.x) < halfW + 1.0 &&
          Math.abs(oz) < depth + 0.6 &&
          py - 2.0 < top
        ) { handleHit(); return; }
      }
      for (let i = coinList.length - 1; i >= 0; i--) {
        const c = coinList[i];
        if (Math.abs(c.position.z) < 1.4 && Math.abs(c.position.x - px) < 1.7 && py < 4.6) {
          scene.remove(c); coinList.splice(i, 1);
          coins++; score += 50; coinDing(); pushHud();
        }
      }
    }

    function handleSpawning(dt) {
      const travel = speed * dt;
      distance += travel;
      if (distance > nextObstacle) {
        spawnObstacle(-400);
        nextObstacle += 35 + Math.random() * 40 - speed / 20;
      }
      if (distance > nextCoin) {
        spawnCoins(-400);
        nextCoin += 40 + Math.random() * 60;
      }
      if (distance > nextEnv) {
        spawnEnvironment(-500);
        nextEnv += 30;
      }
    }

    const clock = new THREE.Clock();
    function animate() {
      if (destroyed) return;
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      animTime += dt * 15;

      if (phaseNow === "playing") {
        speed = BASE_SPEED + distance / 1000;
        playerGroup.position.x += (targetX - playerGroup.position.x) * 15 * dt;
        if (jumping) {
          pTorso.position.y += yVel * dt;
          yVel += GRAVITY * dt;
          if (pTorso.position.y <= PLAYER_BASE_Y) {
            pTorso.position.y = PLAYER_BASE_Y;
            jumping = false; yVel = 0;
          }
        }
        const jumpH = Math.max(0, pTorso.position.y - PLAYER_BASE_Y);
        const ss = Math.max(0.2, 0.7 - jumpH / 10);
        pShadow.scale.set(ss, ss, 1);
        animateSprite(playerTex);
        animateSprite(monsterTex);
        if (hitTimer > 0) hitTimer -= dt;
        if (blinkT > 0) {
          blinkT -= dt;
          pTorso.visible = Math.floor(blinkT / 0.15) % 2 === 0;
          if (blinkT <= 0) pTorso.visible = true;
        }
        // ACP follows the runner's lane, closing in after a hit
        monsterGroup.position.x += (playerGroup.position.x - monsterGroup.position.x) * 5 * dt;
        monsterZ += (targetMonsterZ - monsterZ) * 2 * dt;
        monsterGroup.position.z = playerGroup.position.z + monsterZ;

        const moveZ = speed * dt;
        for (let i = obstacles.length - 1; i >= 0; i--) {
          obstacles[i].mesh.position.z += moveZ;
          if (obstacles[i].mesh.position.z > 20) { scene.remove(obstacles[i].mesh); obstacles.splice(i, 1); }
        }
        for (let i = coinList.length - 1; i >= 0; i--) {
          const c = coinList[i];
          c.position.z += moveZ;
          c.rotation.y += 4 * dt;
          c.position.y = 1.2 + Math.sin(animTime + i) * 0.3;
          if (c.position.z > 20) { scene.remove(c); coinList.splice(i, 1); }
        }
        for (let i = envList.length - 1; i >= 0; i--) {
          envList[i].position.z += moveZ;
          if (envList[i].position.z > 50) { scene.remove(envList[i]); envList.splice(i, 1); }
        }
        handleSpawning(dt);
        checkCollisions();
        score += (speed / 5) * dt;
        hudT += dt;
        if (hudT > 0.15) { hudT = 0; pushHud(); }
      } else if (phaseNow === "caught") {
        animateSprite(caughtTex);
      } else {
        // ready / over: idle run-in-place behind the overlay
        animateSprite(playerTex);
        animateSprite(monsterTex);
      }

      camera.position.x += (playerGroup.position.x * 0.5 - camera.position.x) * 5 * dt;
      const camY = 10 + (jumping ? (pTorso.position.y - PLAYER_BASE_Y) * 0.4 : 0);
      camera.position.y += (camY - camera.position.y) * 3 * dt;
      camera.position.z += (playerGroup.position.z + 21 - camera.position.z) * 3 * dt;
      camera.lookAt(playerGroup.position.x * 0.2, 2.8, playerGroup.position.z - 30);
      if (hitTimer > 1.8 && phaseNow === "playing") {
        camera.position.x += (Math.random() - 0.5) * 1.2;
        camera.position.y += (Math.random() - 0.5) * 1.2;
      }
      renderer.render(scene, camera);
    }
    pushHud();
    animate();

    // ---------- input ----------
    function onKey(e) {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { moveLeft(); e.preventDefault(); }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { moveRight(); e.preventDefault(); }
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
        if (phaseNow === "playing") jump();
        e.preventDefault();
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { fastFall(); e.preventDefault(); }
    }
    let tsX = 0, tsY = 0;
    const el = renderer.domElement;
    function onTouchStart(e) { tsX = e.touches[0].clientX; tsY = e.touches[0].clientY; }
    function onTouchEnd(e) {
      const dx = e.changedTouches[0].clientX - tsX;
      const dy = e.changedTouches[0].clientY - tsY;
      if (Math.abs(dx) > Math.abs(dy)) { if (dx > 30) moveRight(); else if (dx < -30) moveLeft(); }
      else { if (dy < -30) jump(); else if (dy > 30) fastFall(); }
    }
    window.addEventListener("keydown", onKey);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });

    apiRef.current = { start, moveLeft, moveRight, jump, fastFall };

    return () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKey);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      Object.values(SOUNDS).forEach((a) => { try { a.pause(); } catch (e) {} });
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      renderer.dispose();
      if (el.parentNode === mount) mount.removeChild(el);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character]);

  const api = () => apiRef.current;

  return (
    <div className="game-wrap">
      <div className="game-topbar">
        <h1>{isSunny ? "💃🏽 Caught Sunny" : "🧔🏽‍♂️ Caught Modi"}</h1>
        <button type="button" className="btn" onClick={onBack}>
          ← Change runner
        </button>
      </div>

      <div className="stage">
        <div ref={mountRef} className="stage-canvas" />
        <div ref={damageRef} className="damage-overlay" />

        {(phase === "playing" || phase === "caught") && (
          <div className="hud-bar">
            <span className="hud-item">⭐ {hud.score}m</span>
            <span className="hud-item">🪙 {hud.coins}</span>
            <span className="hud-item">❤️ {hud.lives}</span>
          </div>
        )}

        {phase === "ready" && (
          <div className="overlay">
            <h2>{isSunny ? "Caught Sunny" : "Caught Modi"}</h2>
            <p>
              Monster ACP is chasing {runnerName}! Dodge brick walls, jump
              boulders, collect coins. Touch an obstacle and ACP lunges in
              close behind you — 3 hits and he catches you.
            </p>
            <p className="overlay-controls">
              ⌨️ Arrow keys: ← → lanes, ↑ jump, ↓ drop
              <br />📱 Swipe to move and jump
            </p>
            <button type="button" className="big-btn" onClick={() => api().start?.()}>
              Run!
            </button>
          </div>
        )}

        {phase === "over" && (
          <div className="overlay">
            <h2>Caught!</h2>
            <p>The Monster ACP got {runnerName}.</p>
            <p className="final-stats">
              Distance: <strong>{hud.score}m</strong>
              <br />Coins Collected: <strong>{hud.coins}</strong>
            </p>
            <button type="button" className="big-btn" onClick={() => api().start?.()}>
              Run Again
            </button>
          </div>
        )}
      </div>

      <div className="touch-controls">
        <div className="touch-group">
          <button type="button" className="touch-btn" aria-label="Move left"
            onPointerDown={(e) => { e.preventDefault(); api().moveLeft?.(); }}>←</button>
          <button type="button" className="touch-btn" aria-label="Move right"
            onPointerDown={(e) => { e.preventDefault(); api().moveRight?.(); }}>→</button>
        </div>
        <div className="touch-group">
          <button type="button" className="touch-btn" aria-label="Fast fall"
            onPointerDown={(e) => { e.preventDefault(); api().fastFall?.(); }}>↓</button>
          <button type="button" className="touch-btn jump" aria-label="Jump"
            onPointerDown={(e) => { e.preventDefault(); api().jump?.(); }}>⬆ JUMP</button>
        </div>
      </div>
    </div>
  );
}
