// Matches a message line, Android or iPhone style:
//   12/03/2024, 21:45 - Ali: hey
//   [12/03/2024, 21:45:12] Ali: hey
const LINE_REGEX =
  /^\[?(\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APap][Mm])?)\]?\s*(?:-\s)?([^:]+?):\s(.*)$/;

// Any line that begins with a date (used to spot system messages)
const STARTS_WITH_DATE = /^\[?\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4},?\s/;

// Messages that aren't real text
const JUNK = ["<Media omitted>", "image omitted", "This message was deleted"];

// Common words that would swamp the top-5 list
const STOP_WORDS = new Set([
  "that",
  "this",
  "with",
  "have",
  "just",
  "what",
  "like",
  "your",
  "they",
  "then",
  "from",
  "will",
  "would",
  "there",
  "about",
  "been",
]);

let messages = []; // every message in the chat: { sender, text }

const PROFILE_KEY = "rizzler-profile";
const SAMPLE_COUNT = 30;

const profileSection = document.getElementById("profile-section");
const profileSummary = document.getElementById("profile-summary");
const samplesEl = document.getElementById("samples");
const saveProfileBtn = document.getElementById("save-profile-btn");
const deleteProfileBtn = document.getElementById("delete-profile-btn");
const profileStatus = document.getElementById("profile-status");

const fileInput = document.getElementById("file-input");
const pickPerson = document.getElementById("pick-person");
const personSelect = document.getElementById("person-select");
const resultsEl = document.getElementById("results");
const savedNotice = document.getElementById("saved-notice");

// PARSE: turn the raw text file into a list of messages
function parseChat(text) {
  const result = [];
  let last = null;

  for (const rawLine of text.split(/\r?\n/)) {
    // iPhone exports hide invisible characters at the start of lines
    const line = rawLine.replace(/[\u200e\u200f]/g, "");
    const match = line.match(LINE_REGEX);

    if (match) {
      last = { sender: match[3].trim(), text: match[4] };
      result.push(last);
    } else if (STARTS_WITH_DATE.test(line)) {
      last = null; // a system message like "Ali joined", skip it
    } else if (last) {
      last.text += "\n" + line; // a multi-line message continues
    }
  }
  return result;
}

// ANALYZE: measure one person's texting style
function analyze(sender) {
  const mine = messages
    .filter((m) => m.sender === sender)
    .map((m) => m.text)
    .filter((t) => !JUNK.some((j) => t.includes(j)));

  const count = mine.length;
  if (count === 0) return null;

  const words = mine.reduce((sum, t) => sum + t.split(/\s+/).length, 0);
  const withEmoji = mine.filter((t) =>
    /\p{Extended_Pictographic}/u.test(t),
  ).length;
  const questions = mine.filter((t) => t.trim().endsWith("?")).length;
  const lowercase = mine.filter((t) => t === t.toLowerCase()).length;
  // messages containing a laugh
  const laughs = mine.filter((t) => /haha|\blol\b/i.test(t)).length;

  // longest message, measured in words
  const longest = mine.reduce(
    (max, t) => Math.max(max, t.split(/\s+/).length),
    0,
  );

  // top 5 words: count each word in an object, then sort
  const counts = {};
  for (const t of mine) {
    const found = t.toLowerCase().match(/[\p{L}']+/gu) || [];
    for (const word of found) {
      if (word.length < 4 || STOP_WORDS.has(word)) continue;
      counts[word] = (counts[word] || 0) + 1;
    }
  }
  const topWords = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return {
    count: count,
    avgWords: (words / count).toFixed(1),
    emojiPct: Math.round((withEmoji / count) * 100),
    questionPct: Math.round((questions / count) * 100),
    lowercasePct: Math.round((lowercase / count) * 100),
    laughPct: Math.round((laughs / count) * 100),
    longest: longest,
    topWords: topWords,
  };
}

// SCRUB: remove private details from a message
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function scrub(text, otherNames) {
  let out = text
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\S+@\S+\.\S+/g, "[email]")
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\S+@\S+\.\S+/g, "[email]")
    .replace(/(^|\s)@[\w.]{2,30}/g, "$1[handle]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[number]");

  // hide the first names of everyone else in the chat
  for (const name of otherNames) {
    const first = name.split(/\s+/)[0];
    if (first.length < 2 || /\d/.test(first)) continue;
    out = out.replace(
      new RegExp("\\b" + escapeRegex(first) + "\\b", "gi"),
      "[name]",
    );
  }
  return out;
}

// SHUFFLE: random order (Fisher-Yates)
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// SAMPLE: pick a varied set of messages (short, medium and long)
function pickSamples(texts, n) {
  const wordCount = (t) => t.split(/\s+/).length;
  const unique = [...new Set(texts)].filter(
    (t) => t.length >= 2 && wordCount(t) <= 40,
  );

  const short = shuffle(unique.filter((t) => wordCount(t) <= 3));
  const medium = shuffle(
    unique.filter((t) => wordCount(t) > 3 && wordCount(t) <= 10),
  );
  const long = shuffle(unique.filter((t) => wordCount(t) > 10));

  const third = Math.ceil(n / 3);
  const picked = [
    ...short.slice(0, third),
    ...medium.slice(0, third),
    ...long.slice(0, third),
  ];

  // if one bucket was small, fill the rest from everything else
  if (picked.length < n) {
    const rest = shuffle(unique.filter((t) => !picked.includes(t)));
    picked.push(...rest.slice(0, n - picked.length));
  }
  return shuffle(picked).slice(0, n);
}

// DESCRIBE: turn the numbers into a sentence an AI can use
function describeStyle(stats, emojis) {
  const avg = Number(stats.avgWords);
  const parts = [];

  parts.push(
    avg < 5
      ? "writes very short messages"
      : avg < 12
        ? "writes medium-length messages"
        : "writes long messages",
  );
  parts.push(
    stats.lowercasePct > 70
      ? "mostly types in all lowercase"
      : stats.lowercasePct > 30
        ? "sometimes types in lowercase"
        : "uses normal capitalization",
  );
  parts.push(
    stats.emojiPct > 30
      ? "uses emoji a lot"
      : stats.emojiPct > 8
        ? "uses emoji occasionally"
        : "rarely uses emoji",
  );
  if (emojis.length > 0) parts.push("favorite emoji: " + emojis.join(" "));
  if (stats.questionPct > 25) parts.push("asks a lot of questions");
  if (stats.laughPct > 15) parts.push("often laughs with haha/lol");

  return "This person " + parts.join(", ") + ".";
}

// BUILD: assemble the profile for one person
function buildProfile(sender) {
  const stats = analyze(sender);
  if (!stats) return null;

  const others = [...new Set(messages.map((m) => m.sender))].filter(
    (n) => n !== sender,
  );

  const texts = messages
    .filter((m) => m.sender === sender)
    .map((m) => m.text)
    .filter((t) => !JUNK.some((j) => t.includes(j)))
    .map((t) => scrub(t, others));

  // most-used emoji
  const emojiCounts = {};
  for (const t of texts) {
    for (const e of t.match(/\p{Extended_Pictographic}/gu) || []) {
      emojiCounts[e] = (emojiCounts[e] || 0) + 1;
    }
  }
  const emojis = Object.entries(emojiCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map((pair) => pair[0]);

  return {
    summary: describeStyle(stats, emojis),
    samples: pickSamples(texts, SAMPLE_COUNT),
  };
}

// SHOW: display the profile with a checkbox on each sample
let currentProfile = null;

function showProfile(sender) {
  currentProfile = buildProfile(sender);
  profileSection.hidden = !currentProfile;
  if (!currentProfile) return;

  profileSummary.textContent = currentProfile.summary;
  samplesEl.textContent = "";
  profileStatus.textContent = "";

  for (const text of currentProfile.samples) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = true;
    label.appendChild(box);
    label.appendChild(document.createTextNode(" " + text));
    samplesEl.appendChild(label);
  }
}

// SAVE: keep only the style profile, never the full chat
function saveProfile() {
  const kept = [];
  for (const label of samplesEl.querySelectorAll("label")) {
    if (label.querySelector("input").checked) {
      kept.push(label.textContent.trim());
    }
  }
  const profile = {
    summary: currentProfile.summary,
    samples: kept,
    savedAt: Date.now(),
  };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  profileStatus.textContent = "Saved " + kept.length + " samples.";
  checkSavedProfile();
}

function deleteProfile() {
  localStorage.removeItem(PROFILE_KEY);
  profileStatus.textContent = "Saved profile deleted.";
  checkSavedProfile();
}

function checkSavedProfile() {
  try {
    const text = localStorage.getItem(PROFILE_KEY);
    if (!text) {
      savedNotice.hidden = true;
      return;
    }
    const profile = JSON.parse(text);
    savedNotice.textContent =
      "Saved profile found (" + profile.samples.length + " samples)";
    savedNotice.hidden = false;
  } catch (error) {
    console.log("Could not read saved profile:", error);
    savedNotice.hidden = true;
  }
}

saveProfileBtn.addEventListener("click", saveProfile);
deleteProfileBtn.addEventListener("click", deleteProfile);

// RENDER: show the stats on the page
function render(stats) {
  resultsEl.textContent = ""; // clear old results

  if (!stats) {
    resultsEl.textContent = "No messages found for that person.";
    return;
  }

  const lines = [
    "Messages: " + stats.count,
    "Average length: " + stats.avgWords + " words",
    "Messages with emoji: " + stats.emojiPct + "%",
    "Messages that are questions: " + stats.questionPct + "%",
    "Messages in all lowercase: " + stats.lowercasePct + "%",
    "Messages with haha/lol: " + stats.laughPct + "%",
    "Longest message: " + stats.longest + " words",
  ];

  for (const line of lines) {
    const p = document.createElement("p");
    p.textContent = line;
    resultsEl.appendChild(p);
  }

  const top = document.createElement("p");
  top.textContent =
    "Top words: " +
    stats.topWords.map((pair) => pair[0] + " (" + pair[1] + ")").join(", ");
  resultsEl.appendChild(top);
}

// LISTEN: when a file is chosen
fileInput.addEventListener("change", async function () {
  const file = fileInput.files[0];
  if (!file) return;

  const text = await file.text();
  messages = parseChat(text);

  // fill the dropdown with each person in the chat
  const senders = [...new Set(messages.map((m) => m.sender))];
  personSelect.textContent = "";
  for (const name of senders) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    personSelect.appendChild(option);
  }

  pickPerson.hidden = senders.length === 0;
  if (senders.length === 0) {
    resultsEl.textContent =
      "Couldn't read any messages. Is this a WhatsApp export?";
    return;
  }
  render(analyze(senders[0]));
  showProfile(senders[0]);
});

personSelect.addEventListener("change", function () {
  render(analyze(personSelect.value));
  showProfile(personSelect.value);
});

checkSavedProfile();
