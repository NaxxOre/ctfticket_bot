const { getBot } = require("./bot-logic");

module.exports = async (req, res) => {
  if (req.method === "GET") {
    res.status(200).json({ status: "ok", message: "Bot is running" });
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    let body = req.body;
    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    if (!body || !body.update_id) {
      res.status(400).json({ error: "Invalid update" });
      return;
    }

    const bot = getBot();
    await bot.handleUpdate(body);
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Bot error:", error.message, error.stack);
    res.status(200).json({ ok: true });
  }
};
