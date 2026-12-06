# Set Chrome Web Store OAuth secrets in the GitHub repository without echoing
# them. Requires `gh auth login` with repo scope.
#
# Either export the three values first, or answer the hidden prompts:
#   $env:CWS_CLIENT_ID="..."
#   $env:CWS_CLIENT_SECRET="..."
#   $env:CWS_REFRESH_TOKEN="..."
#   npm run github:secrets

$ErrorActionPreference = "Stop"
$repo = "kntism/Web2Markdown"
$names = @("CWS_CLIENT_ID", "CWS_CLIENT_SECRET", "CWS_REFRESH_TOKEN")

foreach ($name in $names) {
  $value = [Environment]::GetEnvironmentVariable($name)

  if (-not $value) {
    $secure = Read-Host -Prompt "Enter $name (input hidden)" -AsSecureString
    $value = [System.Net.NetworkCredential]::new("", $secure).Password
  }

  if (-not $value) { throw "Empty value for $name" }

  # Piping to gh reads from stdin, so the secret never appears in the command
  # line, logs or this script.
  $value | gh secret set $name --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "Failed to set $name" }

  Write-Output "$name set in $repo"
}

Write-Output "Done. Secret values were not printed."