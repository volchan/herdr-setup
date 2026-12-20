' Plannotator's browser on Windows (PLANNOTATOR_BROWSER): it runs `cmd /c start "" <this> <url>`,
' and a .vbs starts without a console window. Hands the URL to herdr-open-url beside it.
Set fso = CreateObject("Scripting.FileSystemObject")
script = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), "herdr-open-url")
If WScript.Arguments.Count > 0 Then
  CreateObject("WScript.Shell").Run "node """ & script & """ """ & WScript.Arguments(0) & """", 0, False
End If
