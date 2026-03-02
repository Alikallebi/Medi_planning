# Guide pour activer GitHub Copilot Pro dans VS Code

## Étape 1: Installer GitHub CLI

### Option A: Via Winget (recommandé)
Ouvrir PowerShell et exécuter:
```powershell
winget install GitHub.cli
```

### Option B: Téléchargement manuel
Télécharger l'installateur depuis: https://github.com/cli/cli/releases

## Étape 2: Authentification

Après l'installation, redémarrer le terminal et exécuter:
```powershell
gh auth login
```

Suivre les instructions:
1. Sélectionner "GitHub.com"
2. Sélectionner "HTTPS"
3. Sélectionner "Login with a web browser"
4. Copier le code à usage unique affiché dans le terminal
5. Le coller dans le navigateur et autoriser

## Étape 3: Activer Copilot Pro

Une fois authentifié, vérifier l'abonnement:
```powershell
gh copilot subscription
```

Pour s'abonner à Copilot Pro: https://github.com/features/copilot

## Étape 4: Configurer VS Code

1. Ouvrir VS Code
2. Aller dans Extensions (Ctrl+Shift+X)
3. Rechercher "GitHub Copilot" et l'installer
4. Se connecter à GitHub lorsque demandé

## Vérification

Pour vérifier que Copilot est actif:
- Ouvrir un fichier de code
- Commencer à taper du code
- Les suggestions devraient apparaître automatiquement

