const { getBot } = require("./index");

module.exports = async (req, res) => {
  if (req.method === "POST") {
    try {
      const bot = getBot();
      await bot.handleUpdate(req.body);
      res.status(200).json({ ok: true });
    } catch (error) {
      console.error("Error handling update:", error);
      res.status(200).json({ ok: true });
    }
  } else if (req.method === "GET") {
    res.status(200).json({
      status: "ok",
      message: "CTF Ticket Bot is running",
    });
  } else {
    res.status(405).json({ error: "Method not allowed" });
  }
};
