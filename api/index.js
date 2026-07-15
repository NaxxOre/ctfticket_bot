const { Bot } = require("grammy");

const BOT_TOKEN = process.env.BOT_TOKEN || "7927365166:AAERGCv13Uno_kWO84PXf1eghP8FmzV8RiQ";
const MAIN_ADMIN = "Xeno_AsTrO";
const TICKET_EXPIRY_MINUTES = 30;
const FLAG = "UITCTF{th4nk_u_f0r_l1ving_1n_Ay3yarw4dy_c0untry}";

let bot;

function getBot() {
  if (!bot) {
    bot = new Bot(BOT_TOKEN);
    setupBotHandlers(bot);
  }
  return bot;
}

const tickets = new Map();
const admins = new Set();
const userTickets = new Map();
const adminCurrentTicket = new Map();
const adminChatIds = new Map();
const sanityStates = new Map();
const adminAddState = new Map();

function parseUsername(ctx) {
  const user = ctx.from;
  if (!user) return null;
  if (user.username) return user.username;
  return `${user.first_name}${user.last_name ? " " + user.last_name : ""}`;
}

function isMainAdmin(username) {
  return username && username.toLowerCase() === MAIN_ADMIN.toLowerCase();
}

function isAdmin(username) {
  if (!username) return false;
  return admins.has(username.toLowerCase()) || isMainAdmin(username);
}

function generateTicketId() {
  return "T" + Math.floor(Math.random() * 9000 + 1000);
}

function setupBotHandlers(bot) {
  bot.command("start", async (ctx) => {
    const username = parseUsername(ctx);
    if (!username) return ctx.reply("Could not identify you. Please set a username.");

    const welcomeMessage = `🎫 *Welcome to CTF Ticket Bot!*

I'm here to help you with any questions during the CTF event.

*Available Commands:*
/ticket - Create a new support ticket
/sanity - Sanity check challenge
/solved - Mark your current ticket as resolved
/help - Show this help message

*How it works:*
1. Use /ticket to create a support ticket
2. Send your question as a normal message or send images
3. An admin will claim your ticket
4. You can chat with the admin through the bot
5. Use /solved when your issue is resolved

_Sip a cup of water and wait_ 💧

Good luck in the CTF! 🏁`;

    return ctx.reply(welcomeMessage, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🎫 Create Ticket", callback_data: "cmd_ticket" }],
          [{ text: "🔍 Sanity Challenge", callback_data: "cmd_sanity" }],
          [{ text: "❓ Help", callback_data: "cmd_help" }],
        ],
      },
    });
  });

  bot.command("help", async (ctx) => {
    return sendHelp(ctx);
  });

  bot.callbackQuery("cmd_help", async (ctx) => {
    await ctx.answerCallbackQuery();
    return sendHelp(ctx);
  });

  async function sendHelp(ctx) {
    const helpMessage = `🎫 *CTF Ticket Bot - Help*

*User Commands:*
/ticket - Create a new support ticket
/sanity - Sanity check challenge
/solved - Mark your current ticket as resolved
/help - Show this help message

*Admin Commands:*
/add_admin - Add an admin (main admin only)
/hand_over - Hand over ticket to another admin
/solved - Mark ticket as resolved

*How tickets work:*
1. Use /ticket to start
2. Send your question or images
3. Wait for an admin to claim your ticket
4. Chat with the admin
5. Use /solved when done

*Note:* You can only have one active ticket at a time. Tickets expire after 30 minutes.`;

    return ctx.reply(helpMessage, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🎫 Create Ticket", callback_data: "cmd_ticket" }],
          [{ text: "🔍 Sanity Challenge", callback_data: "cmd_sanity" }],
        ],
      },
    });
  }

  bot.command("ticket", async (ctx) => {
    return createTicket(ctx);
  });

  bot.callbackQuery("cmd_ticket", async (ctx) => {
    await ctx.answerCallbackQuery();
    return createTicket(ctx);
  });

  async function createTicket(ctx) {
    const username = parseUsername(ctx);
    if (!username) return ctx.reply("Could not identify you. Please set a username.");

    const userId = ctx.from.id;

    if (userTickets.has(userId)) {
      const existingTicketId = userTickets.get(userId);
      const existingTicket = tickets.get(existingTicketId);
      if (existingTicket && existingTicket.status !== "closed" && existingTicket.status !== "expired") {
        return ctx.reply("❌ You already have an active ticket.\nPlease use /solved to close it first or wait for it to expire.", {
          reply_markup: {
            inline_keyboard: [[{ text: "✅ Solved", callback_data: `solved_user_${existingTicketId}` }]],
          },
        });
      }
      userTickets.delete(userId);
    }

    const ticketId = generateTicketId();
    const ticket = {
      id: ticketId,
      userId: userId,
      username: username,
      status: "waiting",
      messages: [],
      claimedBy: null,
      createdAt: Date.now(),
      expiresAt: Date.now() + TICKET_EXPIRY_MINUTES * 60 * 1000,
    };

    tickets.set(ticketId, ticket);
    userTickets.set(userId, ticketId);

    const userMessage = `🎫 *Ticket Created!*

*Ticket ID:* \`${ticketId}\`
*Status:* Waiting for admin

*Send your question as a normal message or send images. An admin will claim your ticket. Just sip a cup of water and wait* 💧

_Ticket expires in ${TICKET_EXPIRY_MINUTES} minutes._`;

    await ctx.reply(userMessage, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel Ticket", callback_data: `cancel_ticket_${ticketId}` }]],
      },
    });

    for (const [adminUsername, adminChatId] of adminChatIds.entries()) {
      try {
        const adminMessage = `🎫 *New Ticket \#${ticketId}*

*From:* @${username}
*User ID:* \`${userId}\`

*Question:*
_Sending their question now..._

_React within ${TICKET_EXPIRY_MINUTES} minutes or it expires._`;

        await bot.api.sendMessage(adminChatId, adminMessage, {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [[{ text: "✋ Take Over", callback_data: `claim_${ticketId}` }]],
          },
        });
      } catch (error) {
        console.log(`Could not notify admin ${adminUsername}: ${error.message}`);
      }
    }

    return null;
  }

  bot.callbackQuery(/^cancel_ticket_(.+)$/, async (ctx) => {
    const ticketId = ctx.match[1];
    const userId = ctx.from.id;

    const ticket = tickets.get(ticketId);
    if (!ticket) {
      return ctx.answerCallbackQuery("❌ Ticket not found.");
    }

    if (ticket.userId !== userId) {
      return ctx.answerCallbackQuery("❌ This is not your ticket.");
    }

    ticket.status = "closed";
    userTickets.delete(userId);

    await ctx.answerCallbackQuery("Ticket cancelled.");
    return ctx.editMessageText(`🎫 *Ticket \#${ticketId} Cancelled*`, { parse_mode: "Markdown" });
  });

  bot.command("solved", async (ctx) => {
    return handleSolved(ctx);
  });

  bot.callbackQuery(/^solved_user_(.+)$/, async (ctx) => {
    const ticketId = ctx.match[1];
    await ctx.answerCallbackQuery();

    const ticket = tickets.get(ticketId);
    if (!ticket) return ctx.editMessageText("❌ Ticket not found.");

    if (ticket.claimedBy) {
      const chatId = adminChatIds.get(ticket.claimedBy);
      if (chatId) {
        try {
          await bot.api.sendMessage(chatId, `✅ *Ticket \#${ticketId} Resolved*\n\n_Closed by the user_`, { parse_mode: "Markdown" });
        } catch (e) {}
      }
      adminCurrentTicket.delete(ticket.claimedBy);
    }

    ticket.status = "closed";
    userTickets.delete(ticket.userId);

    return ctx.editMessageText(`✅ *Ticket \#${ticketId} Resolved*\n\n_Thank you for using CTF Ticket Bot!_`, { parse_mode: "Markdown" });
  });

  bot.callbackQuery(/^solved_admin_(.+)$/, async (ctx) => {
    const ticketId = ctx.match[1];
    const username = parseUsername(ctx);
    await ctx.answerCallbackQuery();

    if (!isAdmin(username)) return ctx.answerCallbackQuery("❌ Only admins can do this.");

    const ticket = tickets.get(ticketId);
    if (!ticket) return ctx.editMessageText("❌ Ticket not found.");

    ticket.status = "closed";
    adminCurrentTicket.delete(username.toLowerCase());
    userTickets.delete(ticket.userId);

    try {
      await bot.api.sendMessage(ticket.userId, `✅ *Ticket \#${ticketId} Resolved*\n\n_Closed by:_ @${username} (Admin)\n\n_Thank you for using CTF Ticket Bot!_`, { parse_mode: "Markdown" });
    } catch (e) {}

    for (const [, chatId] of adminChatIds.entries()) {
      try {
        await bot.api.sendMessage(chatId, `✅ *Ticket \#${ticketId} Resolved by @${username}*`, { parse_mode: "Markdown" });
      } catch (e) {}
    }

    return ctx.editMessageText(`✅ *Ticket \#${ticketId} Resolved*`, { parse_mode: "Markdown" });
  });

  async function handleSolved(ctx) {
    const username = parseUsername(ctx);
    if (!username) return ctx.reply("Could not identify you.");

    const userId = ctx.from.id;

    if (isAdmin(username)) {
      const currentTicketId = adminCurrentTicket.get(username.toLowerCase());
      if (!currentTicketId) {
        return ctx.reply("❌ You don't have an active ticket to resolve.");
      }

      const ticket = tickets.get(currentTicketId);
      if (!ticket) {
        adminCurrentTicket.delete(username.toLowerCase());
        return ctx.reply("❌ This ticket no longer exists.");
      }

      ticket.status = "closed";
      ticket.closedBy = username;
      ticket.closedAt = Date.now();

      try {
        await bot.api.sendMessage(ticket.userId, `✅ *Ticket \#${ticket.id} Resolved*\n\n_Closed by:_ @${username} (Admin)\n\n_Thank you for using CTF Ticket Bot!_`, { parse_mode: "Markdown" });
      } catch (error) {
        console.log(`Could not notify user ${ticket.userId}: ${error.message}`);
      }

      adminCurrentTicket.delete(username.toLowerCase());
      userTickets.delete(ticket.userId);

      for (const [, chatId] of adminChatIds.entries()) {
        try {
          await bot.api.sendMessage(chatId, `✅ *Ticket \#${ticket.id} Resolved by @${username}*`, { parse_mode: "Markdown" });
        } catch (e) {}
      }

      return ctx.reply(`✅ Ticket \#${ticket.id} has been resolved.`, { parse_mode: "Markdown" });
    }

    const ticketId = userTickets.get(userId);
    if (!ticketId) {
      return ctx.reply("❌ You don't have an active ticket.");
    }

    const ticket = tickets.get(ticketId);
    if (!ticket || ticket.status === "closed" || ticket.status === "expired") {
      userTickets.delete(userId);
      return ctx.reply("❌ You don't have an active ticket.");
    }

    ticket.status = "closed";
    ticket.closedBy = username;
    ticket.closedAt = Date.now();

    try {
      if (ticket.claimedBy) {
        const chatId = adminChatIds.get(ticket.claimedBy);
        if (chatId) {
          await bot.api.sendMessage(chatId, `✅ *Ticket \#${ticketId} Resolved*\n\n_Closed by the user_`, { parse_mode: "Markdown" });
        }
        adminCurrentTicket.delete(ticket.claimedBy);
      }
    } catch (error) {
      console.log(`Could not notify admin: ${error.message}`);
    }

    userTickets.delete(userId);

    return ctx.reply(`✅ Your ticket \#${ticketId} has been resolved.`, { parse_mode: "Markdown" });
  }

  bot.command("add_admin", async (ctx) => {
    const username = parseUsername(ctx);
    if (!username) return ctx.reply("Could not identify you.");

    if (!isMainAdmin(username)) {
      return ctx.reply("❌ Only the main admin can add new admins.");
    }

    adminAddState.set(ctx.from.id, "waiting_username");

    return ctx.reply("👤 Send me the username of the new admin.\n\nExample: @admin_name", {
      reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add_admin" }]] },
    });
  });

  bot.callbackQuery("cancel_add_admin", async (ctx) => {
    adminAddState.delete(ctx.from.id);
    await ctx.answerCallbackQuery("Cancelled.");
    return ctx.editMessageText("❌ Add admin cancelled.");
  });

  bot.command("hand_over", async (ctx) => {
    const username = parseUsername(ctx);
    if (!username) return ctx.reply("Could not identify you.");

    if (!isAdmin(username)) {
      return ctx.reply("❌ Only admins can use this command.");
    }

    const currentTicketId = adminCurrentTicket.get(username.toLowerCase());
    if (!currentTicketId) {
      return ctx.reply("❌ You don't have an active ticket to hand over.");
    }

    const ticket = tickets.get(currentTicketId);
    if (!ticket) {
      adminCurrentTicket.delete(username.toLowerCase());
      return ctx.reply("❌ This ticket no longer exists.");
    }

    const availableAdmins = [];
    for (const [adminUsername, chatId] of adminChatIds.entries()) {
      if (adminUsername !== username.toLowerCase() && !adminCurrentTicket.has(adminUsername)) {
        availableAdmins.push(adminUsername);
      }
    }

    if (availableAdmins.length === 0) {
      return ctx.reply("❌ No other admins are available to take over.");
    }

    const keyboard = availableAdmins.map((admin) => [{
      text: `@${admin}`,
      callback_data: `handover_${ticket.id}_${admin}`,
    }]);

    return ctx.reply("👤 Select an admin to hand over the ticket:", {
      reply_markup: { inline_keyboard: keyboard.map(k => [k]) },
    });
  });

  bot.callbackQuery(/^claim_(.+)$/, async (ctx) => {
    const ticketId = ctx.match[1];
    const username = parseUsername(ctx);
    if (!username) return ctx.answerCallbackQuery("Could not identify you.");

    if (!isAdmin(username)) {
      return ctx.answerCallbackQuery("❌ Only admins can claim tickets.");
    }

    const ticket = tickets.get(ticketId);
    if (!ticket) {
      return ctx.answerCallbackQuery("❌ Ticket not found or expired.");
    }

    if (ticket.status !== "waiting") {
      return ctx.answerCallbackQuery("❌ This ticket has already been claimed.");
    }

    if (adminCurrentTicket.has(username.toLowerCase())) {
      return ctx.answerCallbackQuery("❌ You already have an active ticket. Resolve it first.");
    }

    ticket.status = "active";
    ticket.claimedBy = username.toLowerCase();
    adminCurrentTicket.set(username.toLowerCase(), ticketId);

    await ctx.answerCallbackQuery("✅ You have claimed this ticket.");

    try {
      await bot.api.sendMessage(ticket.userId, `✋ *Ticket \#${ticketId} Claimed*\n\n_Your ticket is now handled by @${username}_`, {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [[{ text: "✅ Solved", callback_data: `solved_user_${ticketId}` }]],
        },
      });
    } catch (error) {
      console.log(`Could not notify user ${ticket.userId}: ${error.message}`);
    }

    for (const [adminUsername, chatId] of adminChatIds.entries()) {
      if (adminUsername !== username.toLowerCase()) {
        try {
          await bot.api.sendMessage(chatId, `📌 Ticket \#${ticketId} has been claimed by @${username}`, { parse_mode: "Markdown" });
        } catch (error) {}
      }
    }

    return ctx.editMessageText(`✅ *Ticket \#${ticketId} Claimed*\n\n_Claimed by:_ @${username}`, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Solved", callback_data: `solved_admin_${ticketId}` }],
          [{ text: "🔄 Hand Over", callback_data: `handover_start_${ticketId}` }],
        ],
      },
    });
  });

  bot.callbackQuery(/^handover_start_(.+)$/, async (ctx) => {
    const ticketId = ctx.match[1];
    const username = parseUsername(ctx);
    await ctx.answerCallbackQuery();

    if (!username || !isAdmin(username)) return;

    const ticket = tickets.get(ticketId);
    if (!ticket || ticket.claimedBy !== username.toLowerCase()) return;

    const availableAdmins = [];
    for (const [adminUsername, chatId] of adminChatIds.entries()) {
      if (adminUsername !== username.toLowerCase() && !adminCurrentTicket.has(adminUsername)) {
        availableAdmins.push(adminUsername);
      }
    }

    if (availableAdmins.length === 0) {
      return ctx.reply("❌ No other admins are available.");
    }

    const keyboard = availableAdmins.map((admin) => [{
      text: `@${admin}`,
      callback_data: `handover_${ticketId}_${admin}`,
    }]);

    return ctx.reply("👤 Select an admin to hand over:", {
      reply_markup: { inline_keyboard: keyboard.map(k => [k]) },
    });
  });

  bot.callbackQuery(/^handover_(.+)_(.+)$/, async (ctx) => {
    const ticketId = ctx.match[1];
    const newAdmin = ctx.match[2];
    const username = parseUsername(ctx);
    if (!username) return ctx.answerCallbackQuery("Could not identify you.");

    if (!isAdmin(username)) {
      return ctx.answerCallbackQuery("❌ Only admins can hand over tickets.");
    }

    const ticket = tickets.get(ticketId);
    if (!ticket) return ctx.answerCallbackQuery("❌ Ticket not found.");

    if (ticket.claimedBy !== username.toLowerCase()) {
      return ctx.answerCallbackQuery("❌ You can only hand over tickets you've claimed.");
    }

    if (adminCurrentTicket.has(newAdmin)) {
      return ctx.answerCallbackQuery(`❌ @${newAdmin} already has an active ticket.`);
    }

    ticket.claimedBy = newAdmin;
    adminCurrentTicket.delete(username.toLowerCase());
    adminCurrentTicket.set(newAdmin, ticketId);

    await ctx.answerCallbackQuery(`✅ Ticket handed over to @${newAdmin}`);

    try {
      await bot.api.sendMessage(ticket.userId, `🔄 *Ticket \#${ticketId}*\n\n_Your ticket is now handled by @${newAdmin}_`, {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [[{ text: "✅ Solved", callback_data: `solved_user_${ticketId}` }]],
        },
      });
    } catch (error) {}

    const newAdminChatId = adminChatIds.get(newAdmin);
    if (newAdminChatId) {
      try {
        await bot.api.sendMessage(newAdminChatId, `🔄 *Ticket \#${ticketId}*\n\n_Handed over to you by @${username}_`, {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [{ text: "✅ Solved", callback_data: `solved_admin_${ticketId}` }],
              [{ text: "🔄 Hand Over", callback_data: `handover_start_${ticketId}` }],
            ],
          },
        });
      } catch (error) {}
    }

    for (const [adminUsername, chatId] of adminChatIds.entries()) {
      if (adminUsername !== username.toLowerCase() && adminUsername !== newAdmin) {
        try {
          await bot.api.sendMessage(chatId, `📌 Ticket \#${ticketId} handed over from @${username} to @${newAdmin}`, { parse_mode: "Markdown" });
        } catch (e) {}
      }
    }

    return ctx.editMessageText(`✅ *Ticket \#${ticketId}*\n\n_Handed over to @${newAdmin}_`, { parse_mode: "Markdown" });
  });

  bot.command("sanity", async (ctx) => {
    return startSanity(ctx);
  });

  bot.callbackQuery("cmd_sanity", async (ctx) => {
    await ctx.answerCallbackQuery();
    return startSanity(ctx);
  });

  async function startSanity(ctx) {
    const userId = ctx.from.id;

    sanityStates.set(userId, { step: 1 });

    const message = `🔍 *Sanity Challenge*

Sixty percent of our UITCTF admins are from the land where many artists sang many songs about how beautiful their land is. They want to know if you are one of them. Shh, if you pretend to be one of them, they will give you flag.

*Who are you?*`;

    return ctx.reply(message, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Aung Za Bu", callback_data: "sanity_aung_za_bu" }],
          [{ text: "Chaint K Ko", callback_data: "sanity_chaint_ko" }],
        ],
      },
    });
  }

  bot.callbackQuery(/^sanity_(.+)$/, async (ctx) => {
    const answer = ctx.match[1];
    const userId = ctx.from.id;
    const state = sanityStates.get(userId);

    if (!state) {
      return ctx.answerCallbackQuery("❌ Please start with /sanity");
    }

    if (answer === "aung_za_bu") {
      sanityStates.delete(userId);
      await ctx.answerCallbackQuery("❌ Wrong answer!");
      return ctx.editMessageText("❌ *Wrong answer!*\n\n_Try again with /sanity_", { parse_mode: "Markdown" });
    }

    if (answer === "chaint_ko") {
      sanityStates.set(userId, { step: 2 });
      await ctx.answerCallbackQuery("✅ Correct!");
      return ctx.editMessageText("✅ *Correct!*\n\n*What do you prefer?*", {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "Rice", callback_data: "sanity_rice" }],
            [{ text: "Ramen", callback_data: "sanity_ramen" }],
          ],
        },
      });
    }

    if (answer === "ramen") {
      sanityStates.delete(userId);
      await ctx.answerCallbackQuery("❌ Wrong answer!");
      return ctx.editMessageText("❌ *Wrong answer!*\n\n_Try again with /sanity_", { parse_mode: "Markdown" });
    }

    if (answer === "rice") {
      sanityStates.set(userId, { step: 3 });
      await ctx.answerCallbackQuery("✅ Correct!");
      return ctx.editMessageText("✅ *Correct!*\n\n*Do you know Aung Khant Paing?*", {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "Yes", callback_data: "sanity_yes" }],
            [{ text: "No", callback_data: "sanity_no" }],
          ],
        },
      });
    }

    if (answer === "no") {
      sanityStates.delete(userId);
      await ctx.answerCallbackQuery("❌ Wrong answer!");
      return ctx.editMessageText("❌ *Wrong answer!*\n\n_Try again with /sanity_", { parse_mode: "Markdown" });
    }

    if (answer === "yes") {
      sanityStates.set(userId, { step: 4 });
      await ctx.answerCallbackQuery("✅ Correct!");
      return ctx.editMessageText("✅ *Correct!*\n\n*Show me your NRC (in eng)*\n\n_Example: 00/ABC(N)12345_\n\n_Type your NRC below:_", {
        parse_mode: "Markdown",
      });
    }
  });

  bot.on("message", async (ctx) => {
    const username = parseUsername(ctx);
    if (!username) return;

    const userId = ctx.from.id;
    const text = ctx.message.text;

    if (text && text.startsWith("/")) return;

    if (sanityStates.has(userId)) {
      const state = sanityStates.get(userId);

      if (state.step === 4 && text) {
        const nrc = text.trim();
        const nrcRegex = /^14\/[A-Z]+\([Nn]\)\d+$/;

        if (!nrcRegex.test(nrc)) {
          return ctx.reply("❌ *Invalid NRC format!*\n\n_Example: 14/ABC(N)12345_\n_Must start with 14_", {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "🔄 Try Again", callback_data: "cmd_sanity" }]],
            },
          });
        }

        sanityStates.delete(userId);

        return ctx.reply(`✅ *Correct!*\n\n🎫 *Flag:* \`${FLAG}\``, {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [[{ text: "🔍 Try Sanity Again", callback_data: "cmd_sanity" }]],
          },
        });
      }
    }

    if (adminAddState.has(userId) && isAdmin(username) && text) {
      const newAdminUsername = text.replace("@", "").trim();

      if (!newAdminUsername || newAdminUsername.includes(" ")) {
        return ctx.reply("❌ Please provide a valid username.");
      }

      if (admins.has(newAdminUsername.toLowerCase())) {
        adminAddState.delete(userId);
        return ctx.reply(`❌ @${newAdminUsername} is already an admin.`);
      }

      admins.add(newAdminUsername.toLowerCase());
      adminAddState.delete(userId);

      return ctx.reply(`✅ @${newAdminUsername} has been added as an admin.`, {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [[{ text: "➕ Add Another Admin", callback_data: "cmd_add_admin" }]],
        },
      });
    }

    if (isAdmin(username)) {
      adminChatIds.set(username.toLowerCase(), ctx.chat.id);

      const currentTicketId = adminCurrentTicket.get(username.toLowerCase());
      if (!currentTicketId) {
        return;
      }

      const ticket = tickets.get(currentTicketId);
      if (!ticket || ticket.status !== "active") {
        adminCurrentTicket.delete(username.toLowerCase());
        return;
      }

      let messageContent = "";
      if (ctx.message.text) {
        messageContent = ctx.message.text;
      } else if (ctx.message.photo) {
        messageContent = "[📷 Photo]";
      } else if (ctx.message.document) {
        messageContent = `[📎 ${ctx.message.document.file_name || "Document"}]`;
      } else if (ctx.message.sticker) {
        messageContent = "[🎨 Sticker]";
      } else {
        messageContent = "[Unsupported message type]";
      }

      ticket.messages.push({ from: username, content: messageContent, timestamp: Date.now() });

      try {
        await bot.api.sendMessage(ticket.userId, `💬 *Admin @${username}:*\n${messageContent}`, {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [[{ text: "✅ Solved", callback_data: `solved_user_${ticket.id}` }]],
          },
        });
      } catch (error) {
        console.log(`Could not forward to user ${ticket.userId}: ${error.message}`);
      }

      return;
    }

    const ticketId = userTickets.get(userId);
    if (!ticketId) {
      return ctx.reply("ℹ️ You don't have an active ticket. Use /ticket to create one.", {
        reply_markup: {
          inline_keyboard: [[{ text: "🎫 Create Ticket", callback_data: "cmd_ticket" }]],
        },
      });
    }

    const ticket = tickets.get(ticketId);
    if (!ticket || ticket.status === "closed" || ticket.status === "expired") {
      userTickets.delete(userId);
      return ctx.reply("ℹ️ Your ticket is closed. Use /ticket to create a new one.", {
        reply_markup: {
          inline_keyboard: [[{ text: "🎫 Create Ticket", callback_data: "cmd_ticket" }]],
        },
      });
    }

    if (ticket.status === "waiting") {
      let messageContent = "";
      if (ctx.message.text) {
        messageContent = ctx.message.text;
      } else if (ctx.message.photo) {
        messageContent = "[📷 Photo]";
      } else if (ctx.message.document) {
        messageContent = `[📎 ${ctx.message.document.file_name || "Document"}]`;
      } else {
        messageContent = "[Unsupported message type]";
      }

      ticket.question = messageContent;
      ticket.messages.push({ from: username, content: messageContent, timestamp: Date.now() });

      for (const [adminUsername, chatId] of adminChatIds.entries()) {
        try {
          await bot.api.sendMessage(chatId, `🎫 *Ticket \#${ticketId} - Question from @${username}*\n\n${messageContent}`, {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "✋ Take Over", callback_data: `claim_${ticketId}` }]],
            },
          });
        } catch (error) {
          console.log(`Could not notify admin ${adminUsername}: ${error.message}`);
        }
      }

      return ctx.reply("📨 Your question has been sent. Please wait for an admin.", {
        parse_mode: "Markdown",
      });
    }

    if (ticket.status === "active" && ticket.claimedBy) {
      let messageContent = "";
      if (ctx.message.text) {
        messageContent = ctx.message.text;
      } else if (ctx.message.photo) {
        messageContent = "[📷 Photo]";
      } else if (ctx.message.document) {
        messageContent = `[📎 ${ctx.message.document.file_name || "Document"}]`;
      } else if (ctx.message.sticker) {
        messageContent = "[🎨 Sticker]";
      } else {
        messageContent = "[Unsupported message type]";
      }

      ticket.messages.push({ from: username, content: messageContent, timestamp: Date.now() });

      try {
        const chatId = adminChatIds.get(ticket.claimedBy);
        if (chatId) {
          await bot.api.sendMessage(chatId, `💬 *User @${username} \#${ticketId}:*\n${messageContent}`, {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "✅ Solved", callback_data: `solved_admin_${ticketId}` }],
                [{ text: "🔄 Hand Over", callback_data: `handover_start_${ticketId}` }],
              ],
            },
          });
        }
      } catch (error) {
        console.log(`Could not forward to admin ${ticket.claimedBy}: ${error.message}`);
      }

      return;
    }
  });

  bot.callbackQuery("cmd_add_admin", async (ctx) => {
    const username = parseUsername(ctx);
    await ctx.answerCallbackQuery();

    if (!username || !isMainAdmin(username)) {
      return ctx.reply("❌ Only the main admin can add new admins.");
    }

    adminAddState.set(ctx.from.id, "waiting_username");

    return ctx.reply("👤 Send me the username of the new admin.\n\nExample: @admin_name", {
      reply_markup: { inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_add_admin" }]] },
    });
  });
}

function checkExpiredTickets() {
  const now = Date.now();
  const b = getBot();

  for (const [ticketId, ticket] of tickets.entries()) {
    if (ticket.status !== "closed" && ticket.status !== "expired" && now > ticket.expiresAt) {
      ticket.status = "expired";

      try {
        b.api.sendMessage(ticket.userId, `⏰ *Ticket \#${ticketId} Expired*\n\n_Your ticket has expired after ${TICKET_EXPIRY_MINUTES} minutes. Please create a new one with /ticket_`, { parse_mode: "Markdown" });
      } catch (error) {}

      if (ticket.claimedBy) {
        adminCurrentTicket.delete(ticket.claimedBy.toLowerCase());
      }

      userTickets.delete(ticket.userId);
      tickets.delete(ticketId);
    }
  }
}

setInterval(checkExpiredTickets, 60 * 1000);

module.exports = { getBot };
