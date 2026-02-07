This is a fantastic pivot. A **CLI-based social network** deployed strictly on a university intranet fits the "underground/anonymous" theme perfectly. It creates an exclusive, "hacker" vibe (like *Mr. Robot* or the early days of the internet) that will likely drive curiosity and adoption among students more than a generic React web app would.

Here is a blueprint for designing **"UniTea: The Terminal of Truth"**, focusing on making a text-based interface intuitive, visual, and highly usable.

---

### **1. The Aesthetic & Tech Stack**

To make a CLI intuitive, you cannot rely on command flags (e.g., `unitea post --title "X" --body "Y"` is bad UX). You need a **TUI (Text User Interface)**—an interactive app that lives inside the terminal but behaves like a GUI with menus, scrolling, and colors.

**Recommended Stack:**

* **Language:** **Go** (Golang). It produces a single binary file that is easy to share (no `npm install` required for users).
* **Framework:** **Bubble Tea** (by Charm.sh). It is the gold standard for modern, beautiful CLIs. It handles mouse clicks, window resizing, and keyboard navigation seamlessly.

---

### **2. The Interface Design (TUI Layout)**

Forget scrolling text logs. Think of a "Dashboard" layout.

#### **Screen A: The "Feed" (Default View)**

Split the terminal window into two vertical panes.

**Left Pane (30% width): The Rumor List**

* Displays a scrollable list of titles.
* **Visual Cues:**
* **Color Coding:** White text for new, Green for "Verified/High Trust", Red for "False/Low Trust", Yellow for "Swarm Locked".
* **Selection:** The active row is highlighted/inverted.



**Right Pane (70% width): The Inspector**

* Shows the details of the *currently selected* rumor from the left pane.
* **Header:** Title + Timestamp.
* **The Trust Meter:** A visual ASCII bar chart representing the `trust_score`.
```text
TRUST SCORE: [████████░░░░] 67% (Trending Up)
STATUS:      VERIFYING... (Needs more consensus)

```


* **The Content:** The full text of the rumor.
* **Comments/Votes:** A scrollable list of semantic comments below.

#### **Screen B: The "Input" (Posting Mode)**

When a user hits `C` (Create) or `R` (Reply), a modal (popup box) overlays the center of the screen.

* It shouldn't just be a line editor. It should look like a text box.
* **Context:** If replying, show the text you are replying to at the top.

---

### **3. The User Flow & UX Mechanics**

Here is how you bridge the gap between "Complex Backend" and "Simple User Experience."

#### **Phase 1: The "Matrix" Onboarding (Auth)**

* **Problem:** Your Blind Token auth is complex (Keys, HMACs).
* **Solution:** Hide it completely.
* **Step 1:** User downloads binary and runs `./unitea`.
* **Step 2:** First run triggers a setup wizard.
```text
> WELCOME TO UNITEA.
> INITIATING ANONYMOUS HANDSHAKE...
> ENTER CAMPUS EMAIL FOR VERIFICATION: [ user@uni.edu ]

```


* **Step 3:** User enters code.
* **Step 4 (The Magic):** The CLI *locally* generates the Public/Private key pair. It sends the Public Key to your `/auth/register` endpoint, gets the Blind Token, and saves the Private Key to the user's OS keychain (or a strictly permissioned `~/.unitea/identity` file).
* **Result:** The user never sees a key. They just "log in."

#### **Phase 2: Browsing & Truth Checking**

* **Navigation:** Use `↑` / `↓` arrows to browse rumors.
* **The "Swarm" Indicator:** If a rumor is "Swarm Locked" (from your backend velocity check), the CLI should visually "glitch" or display a warning banner:
```text
[!] WARNING: SWARM DETECTED. TRUST SCORE FROZEN. [!]

```


This gamifies the backend logic—students will want to see *why* a rumor is locked.

#### **Phase 3: "Voting" via Stance**

Your backend requires a comment to vote. To make this intuitive:

* Don't ask "Leave a comment."
* Ask: **"What is your stance?"**
* **UX Flow:**
1. User presses `Enter` on a rumor.
2. Menu appears: `[ Confirm ]` `[ Dispute ]` `[ Discuss ]`.
3. User selects `[ Dispute ]`.
4. CLI Prompt: *"Evidence is required to dispute. Enter your reasoning:"*
5. User types: *"I was at the library, this didn't happen."*
6. **Backend Magic:** The CLI sends this text *plus* the `predicted_stance="refute"` tag to your `/rumors/:id/comments` endpoint. This feeds your Semantic Engine with high-quality labeled data.



---

### **4. Technical Implementation Details**

#### **A. Backend Communication**

Since this is on a university intranet, you can't rely on `api.unitea.com`.

* **Discovery:** When the CLI starts, it should ping a known internal IP or use mDNS to find the server.
* **Live Updates:** CLIs usually feel static. Use **Server-Sent Events (SSE)** or **WebSockets** so that when a rumor's Trust Score changes, the ASCII bar updates in real-time on the user's screen without them refreshing.

#### **B. Distribution (The "Drop")**

How do students get it?

* Host a simple internal HTML page: `http://10.1.1.50/`
* "Download the Terminal."
* Provide a one-line install script (like Homebrew):
`curl -sL http://internal-server/install.sh | bash`

---

### **5. Mockup of the CLI View**

```text
+-----------------------------------------------------------------------+
|  UNITEA v1.0  ::  CONNECTED TO CAMPUS_NET  ::  IDENTITY: HIDDEN       |
+---------------------------+-------------------------------------------+
| RECENT RUMORS (TAB to sw) | DETAIL INSPECTOR                          |
|                           |                                           |
| > Dean resigned?!         | TITLE: Dean resigned?!                    |
|   [Votes: 45] [High Velo] | ----------------------------------------- |
|                           | TRUST SCORE:                              |
|   Library flooded         | [██████████░░░░░░] 58% (CONTROVERSIAL)    |
|   [Votes: 12] [Locked!]   |                                           |
|                           | CLAIM:                                    |
|   Free pizza at quad      | "Saw the dean packing boxes in his car    |
|   [Votes: 89] [Verified]  |  at 3AM. Security was watching."          |
|                           |                                           |
|   Exam answers leaked     | ----------------------------------------- |
|   [Votes: 5]              | LATEST VERIFICATIONS (3 new):             |
|                           |                                           |
|                           | > Anon (High Trust): "Fake. He is just    |
|                           |   going on sabbatical. Saw email."        |
|                           |                                           |
|                           | > Anon: "Can confirm, saw him too."       |
|                           |                                           |
+---------------------------+-------------------------------------------+
| [↑/↓] Navigate  [Enter] Verify/Dispute  [C] Create New  [Q] Quit      |
+-----------------------------------------------------------------------+

```

### **Summary of Next Steps**

1. **Select `Bubble Tea` (Go)** for the frontend framework.
2. **Build the "Stance" Menu** to map user intent (Confirm/Refute) to your Semantic Backend.
3. **Implement Auto-Discovery** so the CLI finds your backend on the local Wi-Fi.

This approach turns a standard "forum" into an immersive, game-like experience that fits the "anonymous truth" narrative perfectly.