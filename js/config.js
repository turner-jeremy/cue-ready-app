// Site-wide settings. Edit these, commit, and the live site updates.
export const CONFIG = {
  // OneDrive "Request files" link. Leave empty to hide the "Send to" button.
  uploadUrl: 'https://plcperth-my.sharepoint.com/:f:/r/personal/jeremy_turner_plc_wa_edu_au/_layouts/15/onedrive.aspx?id=%2Fpersonal%2Fjeremy%5Fturner%5Fplc%5Fwa%5Fedu%5Fau%2FDocuments%2FCue%20Ready%20Uploads&share=cgqSxmqSrjEoSoDLD4bG3vBpEgUDfg5PJD1jD%2DV2y8MJM3qJ1w',
  // Name shown on the send button: "Send to Mr Turner".
  recipientName: 'Mr Turner',

  // Defaults for the technician settings (users can change them; saved per browser).
  defaults: {
    targetLufs: -18,
    ceilingDbtp: -1,
    format: 'wav', // 'wav' | 'aiff'
    bitDepth: 24, // 16 | 24
    sampleRate: 48000, // 44100 | 48000
    silenceDb: -50, // anything quieter than this at the start/end is trimmed
    manualFadeOut: 3, // seconds of fade when the end point is moved in by hand
    manualFadeIn: 0.5, // seconds of fade when the start point is moved in by hand
  },
};
