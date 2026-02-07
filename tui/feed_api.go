package main

import tea "github.com/charmbracelet/bubbletea"

func loadRumorsCmd(baseURL string) tea.Cmd {
	return func() tea.Msg {
		rumors, err := getRumors(baseURL)
		return rumorsMsg{rumors: rumors, err: err}
	}
}

func loadCommentsCmd(baseURL, rumorID string) tea.Cmd {
	return func() tea.Msg {
		comments, err := getComments(baseURL, rumorID)
		return commentsMsg{rumorID: rumorID, comments: comments, err: err}
	}
}

func createRumorCmd(baseURL, sessionID, content string) tea.Cmd {
	return func() tea.Msg {
		rumorID, err := createRumor(baseURL, sessionID, content)
		return createRumorMsg{rumorID: rumorID, err: err}
	}
}

func createCommentCmd(baseURL, sessionID, rumorID, content, stance string, confidence float64) tea.Cmd {
	return func() tea.Msg {
		commentID, err := createComment(baseURL, sessionID, rumorID, content, stance, confidence)
		return createCommentMsg{commentID: commentID, err: err}
	}
}
