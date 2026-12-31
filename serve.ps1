# A tiny web server for trying Wildstep on this computer only.
# Normally started by double-clicking start.bat.
param([int]$Port = 8123, [switch]$NoBrowser)

$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$url = "http://localhost:$Port/"
$types = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.txt'  = 'text/plain; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.woff2' = 'font/woff2'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try {
    $listener.Start()
} catch {
    Write-Host "Could not start at $url"
    Write-Host "Wildstep may already be running in another window. If so, just open that address."
    Write-Host "Details: $($_.Exception.Message)"
    exit 1
}

Write-Host "Wildstep is running at $url"
Write-Host "Keep this window open while you use it. Close it to stop."
if (-not $NoBrowser) { Start-Process $url }

try {
    while ($listener.IsListening) {
        # Waiting in short turns lets Ctrl+C work.
        $pending = $listener.GetContextAsync()
        while (-not $pending.Wait(250)) { }
        $context = $pending.Result
        $response = $context.Response
        try {
            $relative = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
            if ($relative -eq '') { $relative = 'index.html' }
            $file = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $relative))
            $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]

            if (-not $context.Request.IsLocal) {
                $response.StatusCode = 403
            } elseif ($type -and $file.StartsWith($root, 'OrdinalIgnoreCase') -and [IO.File]::Exists($file)) {
                $bytes = [IO.File]::ReadAllBytes($file)
                $response.ContentType = $type
                $response.Headers.Add('Cache-Control', 'no-store')
                $response.ContentLength64 = $bytes.Length
                if ($context.Request.HttpMethod -ne 'HEAD') {
                    $response.OutputStream.Write($bytes, 0, $bytes.Length)
                }
            } else {
                $response.StatusCode = 404
            }
        } catch {
            Write-Host "Request problem: $($_.Exception.Message)"
        } finally {
            try { $response.Close() } catch { }
        }
    }
} finally {
    $listener.Close()
}
