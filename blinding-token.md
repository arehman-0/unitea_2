To verify that two rumors are from the same user without compromising anonymity, we use a concept called a **Persistent Anonymous Credential** (often implemented via **Blind Signatures** during the registration phase).

The key idea is that the "Blind Signature" is used only **once** to validate the student's status, which then allows them to generate a **stable, pseudonymous Token ID**. This Token ID acts like a "username" for the system, but it is mathematically impossible for the server to link it back to the student's email.

Here is the step-by-step breakdown of how this links two rumors to one user:

### 1. The Setup (Creating the Linkable Token)

Instead of a username/password, the user generates a cryptographic key pair (a **Private Key** and a **Public Key**) on their own device. The **Public Key** becomes their **"Token ID"**.

To prove this Token ID is valid (i.e., belongs to a real student) without revealing who they are, we use the **Blind Signature** process:

1. **Blinding:** The user's app takes their **Token ID**, mixes it with a random number (blinds it), and sends this "blinded" code to the server alongside their university email login.
2. **Signing:** The server verifies the email is valid. It then digitally signs the "blinded" code. The server knows *someone* valid asked for a signature, but because it's blinded, it doesn't know *what* the Token ID is.
3. **Unblinding:** The user's app receives the signature, removes the random blinding factor, and is left with a **Valid Server Signature** attached to their original **Token ID**.

### 2. Linking Rumor A and Rumor B

Now the user has a **Token ID** that is verified by the server but is unknown to the server.

* **Posting Rumor A:**
The user submits the rumor along with their **Token ID** and the **Server's Signature**.
* *Server Check:* "Is the signature valid?" → Yes (User is a student).
* *Server Action:* Store Rumor A under `Token_ID_123`.


* **Posting Rumor B:**
The user submits the second rumor using the **same Token ID**.
* *Server Check:* "Is this the same Token ID as before?" → Yes.
* *Server Action:* Link Rumor B to `Token_ID_123` and update the Trust Score associated with `Token_ID_123`.



### 3. Why This Preserves Anonymity

Even though the server sees that `Token_ID_123` posted both rumors, it cannot identify **who** owns `Token_ID_123`.

* When the server signed the token during registration, it was "blinded" (hidden).
* The server has a list of emails it approved (e.g., `student@uni.edu`) and a separate list of Token IDs interacting with the system (`Token_ID_123`).
* Mathematically, there is no link between the two lists. The server knows `student@uni.edu` got *a* token, but it doesn't know *which* one.

### Summary of the Flow

| Action | User's Device | Server Knows |
| --- | --- | --- |
| **Registration** | Generates `Token_ID` (Public Key) | "I signed a blinded token for `student@uni.edu`." |
| **Posting Rumor A** | Sends Rumor A + `Token_ID` | "This is a valid student. I'll assign this to `Token_ID`." |
| **Posting Rumor B** | Sends Rumor B + `Token_ID` | "I recognize `Token_ID`. It's the same user. I will update their score." |
| **Identity Check** | (Keeps Private Key secret) | **Cannot link `Token_ID` back to `student@uni.edu`.** |