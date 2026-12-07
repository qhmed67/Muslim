# Set VITE_GOOGLE_CLIENT_ID in Vercel. Paste the client id when prompted; it is
# not echoed to the screen and not left in your shell history.
$id = (Read-Host 'Paste the Google OAuth Client ID').Trim()
if ($id -notmatch '^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$') {
  Write-Host 'That does not look like an OAuth client id.' -ForegroundColor Red
  Write-Host 'Expected: 123456789012-abcdefg.apps.googleusercontent.com' -ForegroundColor DarkGray
  return
}
foreach ($t in 'production','preview','development') {
  $id | vercel env add VITE_GOOGLE_CLIENT_ID $t --force --no-sensitive | Out-Null
  Write-Host "set for $t" -ForegroundColor Green
}
vercel deploy --prod --yes | Select-Object -Last 1