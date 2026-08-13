// WordListener Offscreen Audio Player
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'playAudio' && request.url) {
        try {
            const audio = new Audio(request.url);
            audio.volume = 1.0;
            audio.play()
                .then(() => sendResponse({ success: true }))
                .catch(err => {
                    console.error('Offscreen media playback failed:', err);
                    sendResponse({ success: false, error: err.message });
                });
        } catch (err) {
            console.error('Offscreen Audio Initialization Error:', err);
            sendResponse({ success: false, error: err.message });
        }
        return true; // Keep channel open for async playback response
    }
});
