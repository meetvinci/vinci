---
title: Install the app
description: Put Vinci on your phone and computer.
---

Vinci is a web app you can install. Installed, it opens in its own window without the browser's address bar, sits on your home screen or in your dock, and notifies you when a bot answers, needs your approval or has a question, even when the app is closed.

You need your team's address, for example `https://acme.example.com`, and the email and password you log in with.

## iPhone and iPad

Needs iOS or iPadOS 16.4 or later (Settings → General → About → iOS Version).

1. Open your team's address in **Safari** and log in with your email and password.
2. Tap **Share** (the square with an arrow), then **Add to Home Screen**. Keep **Open as Web App** on and tap **Add**.
3. Open Vinci from the new icon on your home screen. Notifications only work from this icon, not from a Safari tab.
4. In Vinci, open **Settings → General → Notifications** and tap **Turn on**, then **Allow**. You can also allow when Vinci asks after your first message.

The installed app has its own login and pairing: the first time you open it, you may see the login again.

## Android

1. Open your team's address in **Chrome** and log in.
2. Tap **⋮**, then **Add to Home screen** (or **Install app**), then **Install**.
3. Open Vinci from the new icon, then **Settings → General → Notifications → Turn on**, and **Allow**.

## Mac

- **Safari** (macOS 14 Sonoma or later): open your team's address, log in, then **File → Add to Dock**. Open Vinci from the Dock and turn notifications on in **Settings → General → Notifications**.
- **Chrome or Edge**: open your team's address, log in, then click the install icon at the right of the address bar (or **⋮ → Cast, save and share → Install page as app**). Turn notifications on in **Settings → General → Notifications**. Chrome and Edge deliver notifications while the browser is running, even with the app's window closed.

macOS asks the first time whether to allow notifications from Vinci; you can change it later in **System Settings → Notifications**.

## Windows

Open your team's address in **Edge** or **Chrome**, log in, then click the install icon at the right of the address bar (in Edge: **⋯ → Apps → Install this site as an app**). Turn notifications on in **Settings → General → Notifications**. Notifications arrive while the browser runs in the background.

## Which device gets the notification

One device gets each notification, so your phone and computer do not ring together:

- The device you are using right now, if Vinci is open on it and you used it in the last few minutes. On a computer, Vinci counts as open only while it can show notifications there, or while its window is in front.
- Otherwise the one chosen in **Settings → General → Send notifications to**: *Phone* or *Computer*. If you have no app of that kind with notifications on, the other one gets it.

A muted chat does not notify its replies, but still notifies its questions and approvals, so the bot is not left waiting. **Mute completely** silences those too: the bot then waits a few minutes for an answer nobody sees and gives up. Tapping a notification opens that chat; a waiting approval or question is at the bottom.

## Talk instead of typing

When your admin has turned voice on, the chat box has a microphone button. Press it (allow the microphone the first time), speak in any language, then press **Stop** (the square): your words appear as text where the cursor was, ready to edit. Press **Cancel** (the ×) or Escape to throw a recording away. Nothing goes to the bot until you press Send. A recording stops by itself after 5 minutes. Your voice is sent to OpenAI to make the text and is not kept by Vinci.

## Hear the replies

With voice on, each bot reply has a speaker button (on a phone, in the reply's ⋮ menu): press it to hear the reply, press it again to stop. To hear every new reply as it arrives, press **Read new replies aloud** (the crossed-out loudspeaker next to the microphone). It turns blue, and a short message confirms that new replies will be read aloud; press it again (**Stop reading replies aloud**) to turn it off. You still type or use the microphone to talk. It stays on while that chat is open and turns off when you leave the chat or reload. Sending a message or starting the microphone stops the speech. You hear the reply in its own language, made for listening: code is described, not read, and long lists and tables are summed up. The reply is sent to OpenAI to make the speech, and neither the text nor the audio is kept by Vinci.

## Call a bot

When your admin has allowed calls, a bot's chat has a **Call** button at the top. Press it (allow the microphone the first time) and talk as on the phone: the bot greets you, you ask, it answers aloud. Ask anything you would type; while the bot works the voice tells you it is on it, and what it was asked shows in the chat. When the bot needs your OK for something, it says so and the approval appears on the call screen: tap it, as in the chat (saying "yes" does not approve). If the bot asked another of your bots for help and that bot needs your OK, its card appears too, under its own name. **Mute** silences your microphone; **End call** hangs up. You can also just say goodbye: the bot says goodbye too and hangs up once it has finished speaking (a thanks in the middle of the call does not end it). A call stops by itself at the length your admin set, with a warning a minute before, and you have a number of call minutes per day. After the call the bot writes a short summary of it in the chat. Your voice goes from your browser to OpenAI, which runs the voice; Vinci keeps no audio. You can be in one call at a time; starting one on another device offers to end the first.

## Sign out

Open the menu under your name at the bottom of the sidebar and choose **Sign out**. It removes this device from **Settings → Devices** and ends your login in this browser; on a shared computer, do this before you leave.

## If notifications do not arrive

**Settings → General → Notifications** says what it can:

- *On, even when the app is closed*: all set.
- *On while this page is open*: this browser cannot notify you when Vinci is closed. Install the app or use another browser.
- *Blocked in your browser settings*: allow notifications for your team's address in the browser's or system's settings, then reload.
- *Add the app to your Home Screen first* (iPhone and iPad): follow the iPhone steps above and open the app from its icon.
- *This browser cannot show notifications*: use one of the browsers above.

Removing the device in **Settings → Devices** stops its notifications. On iPhone, deleting the home-screen icon does too.
