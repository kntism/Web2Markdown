# Build Chrome Web Store screenshots from the real extension UI.
# Usage: powershell -ExecutionPolicy Bypass -File store/build.ps1
# Set CHROME_PATH if Chrome/Edge is not in a default location.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$store = $PSScriptRoot

$chrome = $env:CHROME_PATH
if (-not $chrome) {
  $candidates = @(
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
  )
  $chrome = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $chrome) { throw "Chrome or Edge not found. Set CHROME_PATH." }

$profile = Join-Path $env:TEMP ("w2m-store-" + [guid]::NewGuid().ToString("N"))
$flags = @(
  "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
  "--user-data-dir=$profile", "--hide-scrollbars",
  "--allow-file-access-from-files", "--virtual-time-budget=3000"
)

function Url-Of([string]$path) {
  return "file:///" + (($path -replace "\\", "/"))
}

function Capture([string]$page, [string]$out, [int]$width, [int]$height) {
  & $chrome @flags --force-device-scale-factor=2 --window-size="$width,$height" --screenshot="$out" (Url-Of $page) | Out-Null
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $out)) { throw "Capture failed: $page" }
}

function Resize([string]$src, [string]$dst, [int]$width, [int]$height) {
  Add-Type -AssemblyName System.Drawing
  $image = [System.Drawing.Image]::FromFile($src)
  $bitmap = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.DrawImage($image, 0, 0, $width, $height)
  $bitmap.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
  $image.Dispose()
}

function Rewrite([string]$html) {
  return $html.
    Replace('href="./styles/', 'href="../styles/').
    Replace('src="images/', 'src="../images/').
    Replace('src="src/', 'src="../src/')
}

try {
  $popup = Rewrite (Get-Content (Join-Path $root "popup.html") -Raw)
  $status = @"
    <script>
      window.addEventListener("DOMContentLoaded", () => {
        renderStatus(document.getElementById("message"), {
          state: "success",
          title: "Saved",
          tag: "readability",
          detail: "Startup_Runway_Calculator_Without_Burning_Out.md",
          isFile: true,
        });
      });
    </script>
"@
  $popup = $popup.Replace("</body>", $status + "  </body>")
  Set-Content (Join-Path $store "_popup.html") $popup -Encoding utf8

  $version = (Get-Content (Join-Path $root "manifest.json") -Raw | ConvertFrom-Json).version
  $options = Rewrite (Get-Content (Join-Path $root "options.html") -Raw)
  $stub = @"
    <script>
      window.chrome = {
        runtime: { getManifest: () => ({ version: "$version" }) },
        storage: {
          sync: {
            get: async () => ({
              extractionMode: "smart",
              useSiteProcessors: true,
              includeFrontMatter: true,
              excludeTags: "script,style,noscript",
              enabledProcessors: {},
            }),
            set: async () => {},
          },
        },
      };
    </script>
    <script src="../src/shared.js"></script>
"@
  $options = $options.Replace('<script src="../src/shared.js"></script>', $stub)
  Set-Content (Join-Path $store "_options.html") $options -Encoding utf8

  Capture (Join-Path $store "_popup.html") (Join-Path $store "popup-2x.png") 340 205
  Capture (Join-Path $store "_options.html") (Join-Path $store "options-2x.png") 760 720

  Capture (Join-Path $store "shot-1.html") (Join-Path $store "_raw-1.png") 1280 800
  Capture (Join-Path $store "shot-2.html") (Join-Path $store "_raw-2.png") 1280 800
  Capture (Join-Path $store "shot-3.html") (Join-Path $store "_raw-3.png") 1280 800
  Capture (Join-Path $store "promo.html") (Join-Path $store "_raw-promo.png") 440 280

  Resize (Join-Path $store "_raw-1.png") (Join-Path $store "screenshot-1.png") 1280 800
  Resize (Join-Path $store "_raw-2.png") (Join-Path $store "screenshot-2.png") 1280 800
  Resize (Join-Path $store "_raw-3.png") (Join-Path $store "screenshot-3.png") 1280 800
  Resize (Join-Path $store "_raw-promo.png") (Join-Path $store "promo-440x280.png") 440 280

  Write-Output "Store screenshots rebuilt in store/."
} finally {
  Remove-Item $profile -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $store "_popup.html"), (Join-Path $store "_options.html"), (Join-Path $store "_raw-*.png") -Force -ErrorAction SilentlyContinue
}