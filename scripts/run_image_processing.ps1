Add-Type -Path "c:\Users\User\Downloads\PNP\PNP\scripts\ImageProcessor.cs" -ReferencedAssemblies System.Drawing

$rawDir = "c:\Users\User\.gemini\antigravity\brain\2e77366e-e216-4e24-8a16-0e10721cbd8d\.user_uploaded"
$targets = @(
  @{ Raw = "$rawDir\media_1793813609801_3c4c8934.jpg"; Name = "bcpo-hq.png" },
  @{ Raw = "$rawDir\media_1793813647542_dbf4951b.jpg"; Name = "bcps1.png" },
  @{ Raw = "$rawDir\media_1793813678955_ad5158b5.jpg"; Name = "bcps2.png" },
  @{ Raw = "$rawDir\media_1793813711025_82de4a32.jpg"; Name = "bcps3.png" },
  @{ Raw = "$rawDir\media_1793813779393_106a640e.jpg"; Name = "bcps4.png" }
)

$outDirs = @(
  "c:\Users\User\Downloads\PNP\PNP\admin-web\public\stations",
  "c:\Users\User\Downloads\PNP\PNP\backend\public\stations",
  "c:\Users\User\Downloads\PNP\PNP\assets\images\stations"
)

foreach ($d in $outDirs) {
  if (-not (Test-Path $d)) {
    New-Item -ItemType Directory -Path $d -Force | Out-Null
  }
}

$tempOut = "c:\Users\User\Downloads\PNP\PNP\scripts\temp_processed"
if (-not (Test-Path $tempOut)) {
  New-Item -ItemType Directory -Path $tempOut -Force | Out-Null
}

foreach ($item in $targets) {
  $dest = "$tempOut\$($item.Name)"
  Write-Output "Processing $($item.Name) from $($item.Raw)..."
  [ImageProcessor]::MakeOuterTransparentAndCrop($item.Raw, $dest, 230)

  # Check dimensions and corner alpha
  $img = [System.Drawing.Bitmap]::FromFile($dest)
  $tl = $img.GetPixel(0, 0)
  $center = $img.GetPixel([int]($img.Width/2), [int]($img.Height/2))
  Write-Output "   Result: $($img.Width)x$($img.Height), TL Alpha=$($tl.A), Center Alpha=$($center.A)"
  $img.Dispose()

  foreach ($d in $outDirs) {
    Copy-Item $dest "$d\$($item.Name)" -Force
    if ($item.Name -eq "bcpo-hq.png") {
      Copy-Item $dest "$d\command-center.png" -Force
    }
  }
}

Write-Output "All station insignias processed and distributed successfully!"

