"use client";

import { useState } from "react";
import Game from "@/components/Game";

export default function Home() {
  const [character, setCharacter] = useState(null); // null = menu, "modi" | "sunny"

  if (character) {
    return (
      <main className="page">
        <Game character={character} onBack={() => setCharacter(null)} />
      </main>
    );
  }

  return (
    <main className="page">
      <div style={{ fontSize: 54, lineHeight: 1 }}>👹🏃</div>
      <h1 className="title">ACP Chase</h1>
      <p className="subtitle">
        Monster ACP is chasing through the ancient temples! Pick who he is
        chasing, dodge brick walls, jump boulders, collect coins — and
        don&apos;t let him catch you.
      </p>

      <div className="cards">
        <button
          type="button"
          className="card card-modi"
          onClick={() => setCharacter("modi")}
        >
          <div className="face">🧔🏽‍♂️</div>
          <h2>Modiji</h2>
          <p>
            Caught Modi — ACP is right behind Modiji. Three hearts, rising
            speed, and ACP shouting &ldquo;Ruk ruk!&rdquo; on every crash.
          </p>
          <span className="play-btn">▶ Play as Modiji</span>
        </button>

        <button
          type="button"
          className="card card-sunny"
          onClick={() => setCharacter("sunny")}
        >
          <div className="face">💃🏽</div>
          <h2>Sunny Leone</h2>
          <p>
            Caught Sunny — same temple chase, Sunny in her red dress running
            ahead of Monster ACP. How long can she stay ahead?
          </p>
          <span className="play-btn">▶ Play as Sunny</span>
        </button>
      </div>

      <p className="controls-note">
        ⌨️ ← → switch lane &nbsp;•&nbsp; ↑ / Space jump &nbsp;•&nbsp; ↓ fast fall
        <br />
        📱 On mobile: swipe or use the on-screen buttons
      </p>
    </main>
  );
}
