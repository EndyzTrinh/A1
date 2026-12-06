<#
  Cai dat moi truong VS Code cho do an MB01 (Windows).
  Chay trong PowerShell:
    Set-ExecutionPolicy -Scope Process Bypass -Force
    .\setup-vscode.ps1
  (tai file nay tu GitHub: mo file > nut Download raw file, hoac lay trong repo da clone: .\scripts\setup-vscode.ps1)

  Script lam:
    1. Cai Git va VS Code neu chua co (qua winget)
    2. Dat git user.name / user.email trung email Jira (de Smart Commit chay)
    3. Clone repo A1 va chuyen sang nhanh development
    4. Dang nhap GitHub qua Git Credential Manager (mo trinh duyet)
    5. Cai extension Jira, GitHub Pull Requests, GitLens...
    6. Mo VS Code
  Dang nhap Jira (Atlassian) va GitHub trong VS Code van phai bam tay, xem docs/vscode-jira-github.md
#>
param(
  [string]$Folder = (Join-Path $HOME "Documents\A1")
)

$ErrorActionPreference = "Stop"
$RepoUrl = "https://github.com/EndyzTrinh/A1.git"
$Members = [ordered]@{
  "1" = @{ Name = "Trinh Huu Nam";     Email = "trinhhuunam594@gmail.com" }
  "2" = @{ Name = "Nguyen Tai Vinh";   Email = "nguyentaivinh2607@gmail.com" }
  "3" = @{ Name = "Truong Minh Phat";  Email = "phat32101@gmail.com" }
  "4" = @{ Name = "Dang Le Hoang";     Email = "danglehoang.k22@gmail.com" }
  "5" = @{ Name = "Huynh Van Viet";    Email = "Vietdz564@gmail.com" }
}
$Extensions = @(
  "atlassian.atlascode",
  "github.vscode-pull-request-github",
  "eamodio.gitlens",
  "ms-ceintl.vscode-language-pack-vi",
  "dbaeumer.vscode-eslint",
  "esbenp.prettier-vscode",
  "bradlc.vscode-tailwindcss",
  "humao.rest-client",
  "ms-azuretools.vscode-docker"
)

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
              [Environment]::GetEnvironmentVariable("Path", "User")
}
function Ensure-Tool($cmd, $wingetId) {
  if (Get-Command $cmd -ErrorAction SilentlyContinue) { return }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "Khong tim thay '$cmd' va may khong co winget. Hay cai $wingetId thu cong roi chay lai."
  }
  Write-Host "Dang cai $wingetId ..."
  winget install --id $wingetId -e --silent --accept-source-agreements --accept-package-agreements
  Refresh-Path
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "Da cai $wingetId nhung chua thay lenh '$cmd'. Dong PowerShell, mo lai va chay script lan nua."
  }
}

Step "Kiem tra Git va VS Code"
Ensure-Tool "git"  "Git.Git"
Ensure-Tool "code" "Microsoft.VisualStudioCode"
git --version

Step "Chon thanh vien (email phai trung email tai khoan Jira)"
foreach ($k in $Members.Keys) { Write-Host "  $k. $($Members[$k].Name)  <$($Members[$k].Email)>" }
$choice = Read-Host "Nhap so (1-5)"
if (-not $Members.Contains($choice)) { throw "Lua chon khong hop le: $choice" }
$me = $Members[$choice]

git config --global user.name  $me.Name
git config --global user.email $me.Email
git config --global init.defaultBranch main
git config --global core.autocrlf true
git config --global pull.rebase false
git config --global fetch.prune true
git config --global credential.helper manager
Write-Host "Git dung: $($me.Name) <$($me.Email)>"

Step "Clone repo vao $Folder"
if (Test-Path (Join-Path $Folder ".git")) {
  Write-Host "Repo da co, chi cap nhat."
  git -C $Folder fetch --all
} else {
  New-Item -ItemType Directory -Force -Path (Split-Path $Folder) | Out-Null
  Write-Host "Neu trinh duyet mo trang dang nhap GitHub, hay dang nhap va bam Authorize."
  git clone $RepoUrl $Folder
}
$hasDev = git -C $Folder ls-remote --heads origin development
if ($hasDev) {
  git -C $Folder checkout development
  git -C $Folder pull
}

Step "Cai extension VS Code"
foreach ($ext in $Extensions) {
  Write-Host "  $ext"
  code --install-extension $ext --force | Out-Null
}

Step "Xong. Mo VS Code"
code $Folder
Write-Host @"

Viec con lai (bam tay trong VS Code, khoang 3 phut):
  1. Thanh Accounts (goc duoi trai) > Sign in with GitHub
  2. Thanh ben trai > bieu tuong Atlassian > Login to Jira Cloud
     site: trinhhuunam594.atlassian.net, dang nhap bang $($me.Email)
  3. Mo issue MB01 can lam > Start work  (tu tao nhanh feature/MB01-xx-...)
Chi tiet: docs/vscode-jira-github.md
"@ -ForegroundColor Green
