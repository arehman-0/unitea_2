package main

import (
	"fmt"
	"os"
	"strings"

	"github.com/charmbracelet/bubbles/textinput"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

type model struct {
	onboarding onboardingModel
	textInput  textinput.Model
	err        error
	width      int
	height     int
	mode       string
	identity   *identity
	sessionID  string
	feed       feedModel
	createMode bool
	commentMode bool
	commentInput textinput.Model
	commentStance string
}

func initialModel() model {
	baseURL := baseURLFromEnv()
	ti := textinput.New()
	ti.Placeholder = "Write your rumor..."
	ti.CharLimit = 280
	ti.Width = 50
	ti.PromptStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("205"))
	ti.TextStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("205"))

	return model{
		onboarding: newOnboardingModel(baseURL),
		textInput: ti,
		err:       nil,
		mode:      "onboarding",
		commentInput: newCommentInput(),
		commentStance: "discuss",
	}
}

func newCommentInput() textinput.Model {
	ti := textinput.New()
	ti.Placeholder = "Add your reasoning..."
	ti.CharLimit = 280
	ti.Width = 60
	ti.PromptStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("114"))
	ti.TextStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("114"))
	return ti
}

func (m model) Init() tea.Cmd {
	return loadIdentityCmd()
}

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	var cmd tea.Cmd
	var inputCmd tea.Cmd

	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
	case tea.KeyMsg:
		switch msg.String() {
		case "q", "ctrl+c":
			return m, tea.Quit
		case "enter":
			if m.mode == "onboarding" && m.onboarding.screen == screenEmail {
				email := strings.TrimSpace(m.onboarding.emailInput.Value())
				if email != "" {
					m.onboarding.status = "Sending code..."
					cmd = requestCodeCmd(m.onboarding.baseURL, email)
				}
			}
			if m.mode == "onboarding" && m.onboarding.screen == screenCode {
				code := strings.TrimSpace(m.onboarding.codeInput.Value())
				if code != "" {
					m.onboarding.status = "Verifying code..."
					email := strings.TrimSpace(m.onboarding.emailInput.Value())
					cmd = verifyCodeCmd(m.onboarding.baseURL, email, code)
				}
			}
			if m.mode == "feed" {
				if m.createMode {
					value := strings.TrimSpace(m.textInput.Value())
					if value != "" {
						m.feed.status = "Creating rumor..."
						cmd = createRumorCmd(m.onboarding.baseURL, m.sessionID, value)
					}
				} else if m.commentMode {
					value := strings.TrimSpace(m.commentInput.Value())
					selected := m.feed.selectedRumor()
					if selected != nil && value != "" {
						m.feed.status = "Posting comment..."
						cmd = createCommentCmd(m.onboarding.baseURL, m.sessionID, selected.RumorID, value, m.commentStance, 1.0)
					}
				} else {
					selected := m.feed.selectedRumor()
					if selected != nil {
						cmd = loadCommentsCmd(m.onboarding.baseURL, selected.RumorID)
					}
				}
			}
		case "r":
			if m.mode == "feed" {
				cmd = loadRumorsCmd(m.onboarding.baseURL)
			}
		case "c":
			if m.mode == "feed" && !m.createMode && !m.commentMode {
				m.createMode = true
				m.textInput.SetValue("")
				m.textInput.Focus()
			}
		case "a":
			if m.mode == "feed" && !m.createMode && !m.commentMode {
				selected := m.feed.selectedRumor()
				if selected != nil && m.identity != nil && selected.TokenID == m.identity.TokenID {
					m.feed.errorMsg = "Cannot comment on your own rumor."
					break
				}
				m.commentMode = true
				m.commentStance = "discuss"
				m.commentInput.SetValue("")
				m.commentInput.Focus()
			}
		case "esc":
			if m.mode == "feed" && m.createMode {
				m.createMode = false
				m.textInput.Blur()
			}
			if m.mode == "feed" && m.commentMode {
				m.commentMode = false
				m.commentInput.Blur()
			}
		case "1":
			if m.mode == "feed" && m.commentMode {
				m.commentStance = "confirm"
			}
		case "2":
			if m.mode == "feed" && m.commentMode {
				m.commentStance = "refute"
			}
		case "3":
			if m.mode == "feed" && m.commentMode {
				m.commentStance = "discuss"
			}
		case "tab":
			if m.mode == "onboarding" && m.onboarding.screen == screenEmail {
				m.onboarding.emailInput.Focus()
			}
			if m.mode == "onboarding" && m.onboarding.screen == screenCode {
				m.onboarding.codeInput.Focus()
			}
		case "up", "k":
			if m.mode == "feed" && !m.createMode && !m.commentMode && m.feed.selected > 0 {
				m.feed.selected -= 1
				selected := m.feed.selectedRumor()
				if selected != nil {
					cmd = loadCommentsCmd(m.onboarding.baseURL, selected.RumorID)
				}
			}
		case "down", "j":
			if m.mode == "feed" && !m.createMode && !m.commentMode && m.feed.selected < len(m.feed.rumors)-1 {
				m.feed.selected += 1
				selected := m.feed.selectedRumor()
				if selected != nil {
					cmd = loadCommentsCmd(m.onboarding.baseURL, selected.RumorID)
				}
			}
		}
	}
	if m.mode == "feed" && m.createMode {
		m.textInput, inputCmd = m.textInput.Update(msg)
	}
	if m.mode == "feed" && m.commentMode {
		m.commentInput, inputCmd = m.commentInput.Update(msg)
	}
	if m.mode == "onboarding" && m.onboarding.screen == screenEmail {
		m.onboarding.emailInput, inputCmd = m.onboarding.emailInput.Update(msg)
	}
	if m.mode == "onboarding" && m.onboarding.screen == screenCode {
		m.onboarding.codeInput, inputCmd = m.onboarding.codeInput.Update(msg)
	}

	if msgLoaded, ok := msg.(identityLoadedMsg); ok {
		m.onboarding, cmd = m.onboarding.update(msgLoaded)
		if msgLoaded.err == nil && msgLoaded.identity != nil {
			m.identity = msgLoaded.identity
			m.onboarding.status = "Logging in..."
			cmd = loginCmd(m.onboarding.baseURL, msgLoaded.identity)
		}
	}
	if msgRequest, ok := msg.(requestCodeMsg); ok {
		m.onboarding, cmd = m.onboarding.update(msgRequest)
	}
	if msgVerify, ok := msg.(verifyCodeMsg); ok {
		m.onboarding, cmd = m.onboarding.update(msgVerify)
	}
	if msgRegister, ok := msg.(registerMsg); ok {
		m.onboarding, cmd = m.onboarding.update(msgRegister)
		if msgRegister.err == nil {
			m.identity = &msgRegister.identity
			m.onboarding.status = "Logging in..."
			cmd = loginCmd(m.onboarding.baseURL, m.identity)
		}
	}
	if msgLogin, ok := msg.(loginMsg); ok {
		if msgLogin.err != nil {
			m.onboarding.errorMessage = "Login failed."
			m.onboarding.status = ""
		} else {
			m.sessionID = msgLogin.sessionID
			m.mode = "feed"
			m.feed.status = "Loading rumors..."
			cmd = loadRumorsCmd(m.onboarding.baseURL)
		}
	}
	if msgRumors, ok := msg.(rumorsMsg); ok {
		if msgRumors.err != nil {
			m.feed.errorMsg = "Failed to load rumors."
		} else {
			m.feed.rumors = msgRumors.rumors
			m.feed.selected = 0
			m.feed.status = ""
			m.feed.errorMsg = ""
			selected := m.feed.selectedRumor()
			if selected != nil {
				cmd = loadCommentsCmd(m.onboarding.baseURL, selected.RumorID)
			}
		}
	}
	if msgComments, ok := msg.(commentsMsg); ok {
		if msgComments.err != nil {
			m.feed.errorMsg = "Failed to load comments."
		} else {
			m.feed.comments = msgComments.comments
		}
	}
	if msgCreate, ok := msg.(createRumorMsg); ok {
		if msgCreate.err != nil {
			m.feed.errorMsg = "Failed to create rumor."
			m.feed.status = ""
		} else {
			m.createMode = false
			m.textInput.Blur()
			m.feed.status = ""
			m.feed.errorMsg = ""
			cmd = loadRumorsCmd(m.onboarding.baseURL)
		}
	}
	if msgComment, ok := msg.(createCommentMsg); ok {
		if msgComment.err != nil {
			m.feed.errorMsg = "Failed to post comment."
			m.feed.status = ""
		} else {
			m.commentMode = false
			m.commentInput.Blur()
			m.feed.status = ""
			m.feed.errorMsg = ""
			selected := m.feed.selectedRumor()
			if selected != nil {
				cmd = loadCommentsCmd(m.onboarding.baseURL, selected.RumorID)
			}
		}
	}

	return m, tea.Batch(cmd, inputCmd)
}

func (m model) View() string {
	if m.mode == "feed" {
		return lipgloss.NewStyle().Padding(1).Render(renderFeed(m.feed, m.width, m.createMode, m.textInput.View(), m.commentMode, m.commentInput.View(), m.commentStance))
	}
	content := m.onboarding.view()
	return lipgloss.NewStyle().Padding(1).Render(content)
}



func main() {
	p := tea.NewProgram(initialModel(), tea.WithAltScreen())
	if _, err := p.Run(); err != nil {
		fmt.Println("Error running TUI:", err)
		os.Exit(1)
	}
}
