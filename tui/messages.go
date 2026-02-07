package main

type identityLoadedMsg struct {
	identity *identity
	err      error
}

type requestCodeMsg struct {
	err error
}

type verifyCodeMsg struct {
	verificationToken string
	err               error
}

type registerMsg struct {
	identity identity
	err      error
}

type loginMsg struct {
	sessionID string
	err       error
}

type rumorsMsg struct {
	rumors []rumorItem
	err    error
}

type commentsMsg struct {
	rumorID  string
	comments []commentItem
	err      error
}

type createRumorMsg struct {
	rumorID string
	err     error
}

type createCommentMsg struct {
	commentID string
	err       error
}
