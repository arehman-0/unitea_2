package main

import tea "github.com/charmbracelet/bubbletea"

func loginCmd(baseURL string, ident *identity) tea.Cmd {
	return func() tea.Msg {
		challenge, err := requestChallenge(baseURL, ident.TokenID, "login")
		if err != nil {
			return loginMsg{err: err}
		}
		signature, err := signNonce(ident.PrivateKeyPEM, challenge.Nonce)
		if err != nil {
			return loginMsg{err: err}
		}

		resp, err := loginSession(baseURL, ident.TokenID, challenge.ChallengeID, signature)
		if err != nil {
			return loginMsg{err: err}
		}

		return loginMsg{sessionID: resp.SessionID}
	}
}
