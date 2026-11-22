const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// read JSON bodies, but refuse anything bigger than 50 KB
app.use(express.json({ limit: "50kb" }));

// serve the web page from the public folder
app.use(express.static(path.join(__dirname, "public")));

// the API route (fake reply for now, no AI yet)
app.post("/api/suggest", (req, res) => {
  const { message } = req.body;

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Please include a message." });
  }

  res.json({
    suggestions: ["Fake reply 1", "Fake reply 2", "Fake reply 3"],
    talkingPoints: ["Fake talking point"],
  });
});

app.get("/api/health", (req, res) =>
  res.json({ ok: true, time: new Date().toISOString() })
);

app.listen(PORT, () => {
  console.log("Rizzler running at http://localhost:" + PORT);
});
