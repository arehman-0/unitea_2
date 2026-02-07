package main

import (
	"fmt"
	"strings"

	"github.com/charmbracelet/lipgloss"
)

type rumorItem struct {
	RumorID   string  `json:"rumor_id"`
	TokenID   string  `json:"token_id"`
	Content   string  `json:"content"`
	Status    string  `json:"status"`
	TrustScore float64 `json:"trust_score"`
	CreatedAt string  `json:"created_at"`
}

type commentItem struct {
	CommentID string `json:"comment_id"`
	Content   string `json:"content"`
	CreatedAt string `json:"created_at"`
}

type feedModel struct {
	rumors   []rumorItem
	comments []commentItem
	selected int
	status   string
	errorMsg string
}

func (m feedModel) selectedRumor() *rumorItem {
	if len(m.rumors) == 0 || m.selected < 0 || m.selected >= len(m.rumors) {
		return nil
	}
	return &m.rumors[m.selected]
}

func renderFeed(m feedModel, width int, createActive bool, createValue string, commentActive bool, commentValue string, stance string) string {
	leftWidth := 30
	if width > 0 {
		leftWidth = width / 3
	}
	list := renderRumorList(m, leftWidth)
	detail := renderRumorDetail(m, width-leftWidth-1)
	body := lipgloss.JoinHorizontal(lipgloss.Top, list, detail)
	footer := renderLegend(createActive, createValue, commentActive, commentValue, stance, width)
	return lipgloss.JoinVertical(lipgloss.Left, body, footer)
}

func renderRumorList(m feedModel, width int) string {
	var b strings.Builder
	b.WriteString("RECENT RUMORS\n\n")

	if len(m.rumors) == 0 {
		b.WriteString("No rumors yet.\n")
	}

	for i, r := range m.rumors {
		cursor := "  "
		if i == m.selected {
			cursor = "> "
		}
		status := strings.ToUpper(r.Status)
		line := fmt.Sprintf("%s%s (%s)", cursor, truncate(r.Content, width-10), status)
		b.WriteString(line)
		b.WriteString("\n")
	}

	if m.status != "" {
		b.WriteString("\n" + m.status + "\n")
	}
	if m.errorMsg != "" {
		b.WriteString("\nError: " + m.errorMsg + "\n")
	}

	return lipgloss.NewStyle().Width(width).Padding(1).Border(lipgloss.RoundedBorder()).Render(b.String())
}

func renderRumorDetail(m feedModel, width int) string {
	r := m.selectedRumor()
	var b strings.Builder
	b.WriteString("DETAILS\n\n")
	if r == nil {
		b.WriteString("Select a rumor to view details.\n")
		return lipgloss.NewStyle().Width(width).Padding(1).Border(lipgloss.RoundedBorder()).Render(b.String())
	}

	b.WriteString("STATUS: " + strings.ToUpper(r.Status) + "\n")
	b.WriteString(fmt.Sprintf("TRUST: %.2f\n\n", r.TrustScore))
	b.WriteString("CLAIM:\n")
	b.WriteString(wrapText(r.Content, width-4) + "\n\n")
	b.WriteString("COMMENTS:\n")

	if len(m.comments) == 0 {
		b.WriteString("(No comments yet)\n")
	}

	for _, c := range m.comments {
		b.WriteString("- " + wrapText(c.Content, width-6) + "\n")
	}

	return lipgloss.NewStyle().Width(width).Padding(1).Border(lipgloss.RoundedBorder()).Render(b.String())
}

func renderLegend(createActive bool, createValue string, commentActive bool, commentValue string, stance string, width int) string {
	legend := "[Up/Down] Navigate  [Enter] Reload  [A] Comment  [R] Refresh  [C] Create  [Q] Quit"
	if createActive {
		legend = "[Enter] Submit rumor  [Esc] Cancel"
	}
	if commentActive {
		legend = "[1] Confirm  [2] Refute  [3] Discuss  [Enter] Submit  [Esc] Cancel"
	}

	line := legend
	if width > 0 {
		line = padRight(legend, width)
	}

	var b strings.Builder
	b.WriteString(line + "\n")
	if createActive {
		b.WriteString("New rumor: " + createValue)
	}
	if commentActive {
		b.WriteString("Comment (" + strings.ToUpper(stance) + "): " + commentValue)
	}

	return lipgloss.NewStyle().Padding(1).Border(lipgloss.RoundedBorder()).Render(b.String())
}

func padRight(text string, width int) string {
	if len(text) >= width {
		return text
	}
	return text + strings.Repeat(" ", width-len(text))
}

func truncate(text string, max int) string {
	value := strings.TrimSpace(text)
	if max <= 0 || len(value) <= max {
		return value
	}
	return value[:max-3] + "..."
}

func wrapText(text string, width int) string {
	if width <= 0 {
		return text
	}
	words := strings.Fields(text)
	if len(words) == 0 {
		return ""
	}

	var b strings.Builder
	lineLen := 0
	for _, word := range words {
		if lineLen+len(word)+1 > width {
			b.WriteString("\n")
			lineLen = 0
		}
		if lineLen > 0 {
			b.WriteString(" ")
			lineLen += 1
		}
		b.WriteString(word)
		lineLen += len(word)
	}
	return b.String()
}
