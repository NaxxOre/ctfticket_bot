# CTF Ticket Bot

A Telegram ticket bot for CTF events where players can send messages to admins, admins can claim and handle tickets, and tickets expire after 30 minutes.

## Features

- **User Commands:**
  - `/start` - Welcome message with buttons
  - `/help` - Show available commands
  - `/ticket` - Create a new support ticket
  - `/sanity` - Sanity check challenge
  - `/solved` - Mark ticket as resolved

- **Admin Commands:**
  - `/add_admin` - Add new admin (main admin only)
  - `/hand_over` - Hand over ticket to another admin
  - `/solved` - Mark ticket as resolved

- **Key Features:**
  - Inline buttons for all actions
  - Ticket claiming system with "Take Over" button
  - Real-time message forwarding between users and admins
  - 30-minute ticket expiration
  - One active ticket per user
  - Admins can only handle one ticket at a time
  - Sanity challenge with multi-step verification

- **Sanity Challenge:**
  - Multi-step verification process
  - Answers: Chaint K Ko → Rice → Yes → NRC starting with 14
  - Flag: `UITCTF{th4nk_u_f0r_l1ving_1n_Ay3yarw4dy_c0untry}`

## Setup Instructions

### 1. Deploy to Vercel

#### Option A: Deploy via CLI

1. Install Vercel CLI:
   ```bash
   npm install -g vercel
   ```

2. Login to Vercel:
   ```bash
   vercel login
   ```

3. Deploy the bot:
   ```bash
   vercel
   ```

4. Set environment variable:
   ```bash
   vercel env add BOT_TOKEN
   ```

5. Deploy to production:
   ```bash
   vercel --prod
   ```

#### Option B: Deploy via GitHub

1. Push this code to a GitHub repository
2. Go to [vercel.com](https://vercel.com)
3. Import your GitHub repository
4. Add environment variable: `BOT_TOKEN` with your bot token
5. Deploy

### 2. Set Webhook

After deployment, set the webhook URL for your bot:

```
https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<YOUR_VERCEL_URL>/api/bot
```

### 3. Main Admin

The main admin is `@Xeno_AsTrO`. This admin can:
- Add other admins using `/add_admin`
- Claim and manage all tickets

## File Structure

```
ticket_bot/
├── api/
│   ├── index.js      # Main bot logic
│   └── bot.js        # Vercel serverless handler
├── package.json
├── vercel.json
└── README.md
```

## How It Works

1. User creates a ticket with `/ticket`
2. User sends their question (text or images)
3. Question is forwarded to all admins with "Take Over" button
4. Admin clicks "Take Over" to claim the ticket
5. User is notified which admin is handling their ticket
6. User and admin can chat through the bot
7. Either party can use "Solved" button or `/solved` to close the ticket
8. Tickets expire after 30 minutes if not resolved

## Environment Variables

- `BOT_TOKEN` - Your Telegram bot token from @BotFather

## Notes

- Only one active ticket per user
- Only one active ticket per admin
- Tickets expire after 30 minutes
- Main admin (@Xeno_AsTrO) can add other admins
- Admins can hand over tickets to other available admins
- All actions have inline buttons for easy use
