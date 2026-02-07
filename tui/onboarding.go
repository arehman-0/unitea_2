package main

import (
	"os"
	"strings"

	"github.com/charmbracelet/bubbles/textinput"
	tea "github.com/charmbracelet/bubbletea"
)

type screen int

const (
	screenLoading screen = iota
	screenEmail
	screenCode
	screenRegistering
	screenDone
	screenExisting
)

type onboardingModel struct {
	screen            screen
	status            string
	errorMessage      string
	emailInput        textinput.Model
	codeInput         textinput.Model
	verificationToken string
	baseURL           string
	identity          *identity
}

func newOnboardingModel(baseURL string) onboardingModel {
	email := textinput.New()
	email.Placeholder = "student@uni.edu"
	email.CharLimit = 80
	email.Width = 36
	email.Focus()

	code := textinput.New()
	code.Placeholder = "123456"
	code.CharLimit = 12
	code.Width = 10

	return onboardingModel{
		screen:     screenLoading,
		emailInput: email,
		codeInput:  code,
		baseURL:    baseURL,
	}
}

func loadIdentityCmd() tea.Cmd {
	return func() tea.Msg {
		ident, err := loadIdentity()
		return identityLoadedMsg{identity: ident, err: err}
	}
}

func requestCodeCmd(baseURL, email string) tea.Cmd {
	return func() tea.Msg {
		err := requestCode(baseURL, email)
		return requestCodeMsg{err: err}
	}
}

func verifyCodeCmd(baseURL, email, code string) tea.Cmd {
	return func() tea.Msg {
		verificationToken, err := verifyCode(baseURL, email, code)
		return verifyCodeMsg{verificationToken: verificationToken, err: err}
	}
}

func registerCmd(baseURL, verificationToken string) tea.Cmd {
	return func() tea.Msg {
		publicKeyPEM, privateKeyPEM, err := generateKeyPair()
		if err != nil {
			return registerMsg{err: err}
		}

		resp, err := registerToken(baseURL, verificationToken, publicKeyPEM)
		if err != nil {
			return registerMsg{err: err}
		}

		ident := identity{
			BaseURL:         baseURL,
			TokenID:         resp.TokenID,
			ServerSignature: resp.ServerSignature,
			PublicKeyPEM:    publicKeyPEM,
			PrivateKeyPEM:   privateKeyPEM,
		}

		if err := saveIdentity(ident); err != nil {
			return registerMsg{err: err}
		}

		return registerMsg{identity: ident}
	}
}

func (m onboardingModel) update(msg tea.Msg) (onboardingModel, tea.Cmd) {
	switch msg := msg.(type) {
	case identityLoadedMsg:
		if msg.err == nil && msg.identity != nil {
			m.identity = msg.identity
			m.screen = screenExisting
			m.status = "Identity loaded."
			return m, nil
		}
		m.screen = screenEmail
		return m, nil
	case requestCodeMsg:
		if msg.err != nil {
			m.errorMessage = "Failed to send code."
			m.status = ""
			return m, nil
		}
		m.status = "Code sent. Check your email."
		m.errorMessage = ""
		m.screen = screenCode
		m.codeInput.Focus()
		m.emailInput.Blur()
		return m, nil
	case verifyCodeMsg:
		if msg.err != nil {
			m.errorMessage = "Invalid or expired code."
			m.status = ""
			return m, nil
		}
		m.verificationToken = msg.verificationToken
		m.screen = screenRegistering
		m.status = "Registering device..."
		return m, registerCmd(m.baseURL, m.verificationToken)
	case registerMsg:
		if msg.err != nil {
			m.errorMessage = "Registration failed."
			m.screen = screenEmail
			m.emailInput.Focus()
			return m, nil
		}
		m.identity = &msg.identity
		m.screen = screenDone
		m.status = "Setup complete."
		m.errorMessage = ""
		return m, nil
	}
	return m, nil
}

func (m onboardingModel) view() string {
	var b strings.Builder
	b.WriteString("UNITEA SETUP\n")
	b.WriteString("------------------------------\n")
	b.WriteString("Backend: " + m.baseURL + "\n\n")

	switch m.screen {
	case screenLoading:
		b.WriteString("Loading identity...\n")
	case screenExisting:
		b.WriteString("Identity already exists on this device.\n")
		b.WriteString("Press Q to quit or delete the identity file to re-run setup.\n")
	case screenEmail:
		b.WriteString("Enter campus email to receive a verification code.\n\n")
		b.WriteString("Email: " + m.emailInput.View() + "\n")
		b.WriteString("\nPress Enter to send code.\n")
	case screenCode:
		b.WriteString("Enter the verification code sent to your email.\n\n")
		b.WriteString("Code: " + m.codeInput.View() + "\n")
		b.WriteString("\nPress Enter to verify.\n")
	case screenRegistering:
		b.WriteString(m.status + "\n")
	case screenDone:
		b.WriteString("Setup complete. You can now use UniTea.\n")
		b.WriteString("Press Q to quit.\n")
	}

	if m.status != "" && m.screen != screenRegistering {
		b.WriteString("\n" + m.status + "\n")
	}
	if m.errorMessage != "" {
		b.WriteString("\nError: " + m.errorMessage + "\n")
	}

	return b.String()
}

func baseURLFromEnv() string {
	value := strings.TrimSpace(os.Getenv("UNITEA_API_BASE"))
	if value == "" {
		return "http://localhost:3000"
	}
	return value
}
