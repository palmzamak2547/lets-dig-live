# The only input is a local, validated game line from local.ts, encoded as data.
# This process uses installed SAPI voices only. No network or profile is needed.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$type = [Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$streamType = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 } |
    Select-Object -First 1
$waitForSpeech = $asTask.MakeGenericMethod($streamType)
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
try {
    while ($null -ne ($inputLine = [Console]::ReadLine())) {
        try {
            $payload = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($inputLine)) | ConvertFrom-Json
            $available = $type::AllVoices | Where-Object { $_.Language.StartsWith($payload.lang + '-') }
            $voice = $available | Where-Object { $_.DisplayName -eq $payload.name } | Select-Object -First 1
            if ($null -eq $voice) { $voice = $available | Select-Object -First 1 }
            if ($null -eq $voice) {
                [Console]::WriteLine('missing')
                continue
            }
            $synth.Voice = $voice
            $synth.Options.AudioPitch = [double]$payload.pitch
            $synth.Options.SpeakingRate = [double]$payload.rate
            $operation = $synth.SynthesizeTextToStreamAsync([string]$payload.text)
            $task = $waitForSpeech.Invoke($null, @($operation))
            $speech = $task.GetAwaiter().GetResult()
            $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($speech)
            $memory = New-Object System.IO.MemoryStream
            try {
                $stream.CopyTo($memory)
                [Console]::WriteLine([Convert]::ToBase64String($memory.ToArray()))
            } finally {
                $memory.Dispose()
                $stream.Dispose()
                $speech.Dispose()
            }
        } catch {
            [Console]::WriteLine('error')
        }
    }
} finally {
    $synth.Dispose()
}
