#!/usr/bin/env bash
# Öffentliches Repo eventsbrich/viucore-install aktuell halten – Aufruf nach jedem Release:
#   bash scripts/installer-public.sh
# 1. install.sh übertragen (nur wenn sich etwas geändert hat)
# 2. Release-Notizen des neuesten Releases aus eventsbrich/viucore als Release im Installer-Repo spiegeln
#    (nur der Text – keine Dateien, keine Links ins private Repo; vorhandene Releases bleiben unverändert)
# Braucht die GitHub-CLI (gh), angemeldet mit Schreibrecht auf eventsbrich/viucore-install.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=eventsbrich/viucore-install
QUELLE=eventsbrich/viucore
DATEI=install.sh

# ---------- 1. install.sh ----------
lokal=$(git hash-object "$DATEI")
sha=$(gh api "repos/$REPO/contents/$DATEI" -q .sha 2>/dev/null || true)
version=$(sed -n 's/.*(ViuCore \([0-9.]*\)).*/\1/p' "$DATEI" | head -1)
if [ "$lokal" = "$sha" ]; then
  echo "install.sh ist im öffentlichen Repo schon aktuell."
else
  inhalt=$(base64 -w0 "$DATEI" 2>/dev/null || base64 "$DATEI" | tr -d '\n')
  gh api -X PUT "repos/$REPO/contents/$DATEI" \
    -f message="install.sh für ViuCore ${version:-?}" \
    -f content="$inhalt" \
    ${sha:+-f sha="$sha"} >/dev/null
  echo "install.sh (ViuCore ${version:-?}) nach $REPO übertragen."
fi

# ---------- 2. Release-Notizen ----------
tag=$(gh release view -R "$QUELLE" --json tagName -q .tagName 2>/dev/null || true)
if [ -z "$tag" ]; then
  echo "Kein Release in $QUELLE gefunden – Release-Notizen übersprungen."
  exit 0
fi
if gh release view "$tag" -R "$REPO" >/dev/null 2>&1; then
  echo "Release $tag ist im öffentlichen Repo schon vorhanden."
  exit 0
fi
titel=$(gh release view "$tag" -R "$QUELLE" --json name -q .name)
pre=$(gh release view "$tag" -R "$QUELLE" --json isPrerelease -q .isPrerelease)
notizen=$(mktemp)
trap 'rm -f "$notizen"' EXIT
{
  gh release view "$tag" -R "$QUELLE" --json body -q .body
  printf '\n\n---\n**Installieren:** siehe Anleitung oben (README). **Aktualisieren:** in ViuCore unter Verwaltung → Updates.\n'
  printf '**Install:** see the README. **Update:** in ViuCore under Administration → Updates.\n'
} > "$notizen"
gh release create "$tag" -R "$REPO" --target main --title "$titel" --notes-file "$notizen" \
  $([ "$pre" = "true" ] && echo --prerelease) >/dev/null
echo "Release-Notizen $tag nach $REPO übertragen."
