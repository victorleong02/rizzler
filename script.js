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

const fileInput = document.getElementById("file-input");
const pickPerson = document.getElementById("pick-person");
const personSelect = document.getElementById("person-select");
const resultsEl = document.getElementById("results");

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
});

personSelect.addEventListener("change", function () {
  render(analyze(personSelect.value));
});
