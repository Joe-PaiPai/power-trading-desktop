param([switch]$Test)
$ErrorActionPreference='Stop'
Push-Location "$PSScriptRoot/.."
try {
    $dest='dist/Dianheng'
    New-Item -ItemType Directory -Force build,$dest | Out-Null
    if (!(Test-Path build/wv.zip)) {
        Invoke-WebRequest -UseBasicParsing https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg -OutFile build/wv.zip
    }
    if ((Get-FileHash build/wv.zip).Hash -ne '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA'){throw 'Invalid SDK checksum'}
    Expand-Archive build/wv.zip build/wv -Force
    Copy-Item build/wv/lib/net462/Microsoft.Web.WebView2.Core.dll,build/wv/lib/net462/Microsoft.Web.WebView2.WinForms.dll,build/wv/runtimes/win-x64/native/WebView2Loader.dll,build/wv/LICENSE.txt,build/wv/NOTICE.txt $dest -Force
    node desktop/package.cjs
    if ($LASTEXITCODE){throw 'UI packaging failed'}
    & "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /win32icon:desktop\Dianheng.ico /win32manifest:desktop\app.manifest /platform:x64 /codepage:65001 /out:$dest/Dianheng.exe /reference:System.Security.dll /reference:$dest/Microsoft.Web.WebView2.Core.dll /reference:$dest/Microsoft.Web.WebView2.WinForms.dll desktop\Workbench.cs desktop\Store.cs desktop\ScreenLink.cs
    if ($LASTEXITCODE){throw 'Build failed'}
    $files=@('Dianheng.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','LICENSE.txt','NOTICE.txt','ui/index.html','ui/theme.css','ui/ledger.js','ui/backup.js','ui/import-annual.js','ui/bridge.js','ui/interactions.js','ui/screen.js','ui/monthly.js','ui/load.js','ui/update.js','ui/positions.js','ui/cost.js','ui/navigation.js','ui/exceljs.min.js','ui/ExcelJS-LICENSE.txt')
    $resources=foreach($file in $files){"/resource:$dest/$file,$file"}
    $single='dist/Dianheng-V1.1-win-x64.exe'
    & "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /win32icon:desktop\Dianheng.ico /win32manifest:desktop\app.manifest /platform:x64 /codepage:65001 /out:$single @resources desktop\Launcher.cs
    if ($LASTEXITCODE){throw 'Single EXE build failed'}
    if ($Test){
        $id=[guid]::NewGuid().ToString()
        foreach ($mode in '--write-test','--read-test'){
            $p=Start-Process $single -ArgumentList $mode,$id -WindowStyle Hidden -PassThru
            if (!$p.WaitForExit(25000)){throw "Timeout $mode $id"}
            if ($p.ExitCode -ne 0){throw "Failed $mode $id $(Get-Content $env:TEMP/DH-$id/error.txt -Encoding utf8)"}
            Write-Output "$mode passed"
        }
    }
} finally {Pop-Location}
