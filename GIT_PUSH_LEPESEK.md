# Git push – lépések

A projektben már kész egy commit a `main` branchre, és be van állítva a remote:
- **Remote:** https://github.com/kimuraweb-commits/laktate.git
- **Branch:** main

A kód feltöltéséhez (push) a GitHubnak **be kell jelentkezned**. Választhatsz az alábbiak közül:

---

## 1. GitHub CLI (egyszerű, ajánlott)

Ha van telepítve a `gh` (GitHub CLI):

```bash
gh auth login
```

Kövesd a lépéseket (böngészőben bejelentkezés). Ezután:

```bash
git push -u origin main
```

---

## 2. Personal Access Token (PAT)

1. GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**  
2. **Generate new token** – add meg a nevet, válaszd ki a **repo** scope-ot.  
3. Másold ki a tokent (csak egyszer látható).

A távoli URL-t tokenes verzióra érdemes cserélni (így a push nem kér jelszót):

```bash
git remote set-url origin https://<TE_GITHUB_FELHASZNALONEVED>@github.com/kimuraweb-commits/laktate.git
```

Első push-kor a **Password** helyett a **tokent** add meg.

Vagy egyből tokenes URL:

```bash
git remote set-url origin https://<TOKEN>@github.com/kimuraweb-commits/laktate.git
git push -u origin main
```

(Cseréld a `<TOKEN>` részt a saját tokenre.)

---

## 3. SSH kulcs

Ha már használsz SSH-t a GitHubbal:

```bash
git remote set-url origin git@github.com:kimuraweb-commits/laktate.git
git push -u origin main
```

---

## Push parancs (bármelyik módszer után)

```bash
cd "/Users/zsoltnagy/laktate/cardiac-drift-pro copy"
git push -u origin main
```

A `-u origin main` csak az első push-kor kell; utána elég a `git push`.
