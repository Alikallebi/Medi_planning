# 🔍 Guide de Débogage - Dashboard avec Données Réelles

## ✅ État Actuel

### Backend
- ✅ **Démarré** sur http://localhost:5239
- ✅ **Base de données connectée** (MySQL)
- ✅ **Endpoints testés et fonctionnels** :
  - `/api/structure/statistiques` → 2 pôles, 10 services, 50 utilisateurs
  - `/api/planning/overview` → Données disponibles
  - `/api/staff` → 50 utilisateurs
  
### Frontend  
- ✅ **Service DashboardService créé** avec appels API
- ✅ **Logging ajouté** pour déboguer
- ⚠️ **Nécessite redémarrage** pour charger les modifications

---

## 🚀 Procédure de Test

### 1. Redémarrer le Frontend

**Arrêtez le serveur Angular actuel** (Ctrl+C dans le terminal où tourne `ng serve`)

Puis relancez :
```powershell
cd Front
ng serve
```

### 2. Ouvrir l'Application

1. Ouvrez votre navigateur
2. Allez sur http://localhost:4200
3. **Ouvrez les DevTools (F12)** 
4. Allez dans l'onglet **Console**

### 3. Se Connecter et Aller au Dashboard

1. Connectez-vous avec vos identifiants
2. Naviguez vers le **Dashboard**

### 4. Observer la Console JavaScript

Vous devriez voir des messages comme :

```
🟢 DashboardComponent.loadDashboardData() appelé avec serviceId: 1
🟢 Appel DashboardService avec actualServiceId: 1
🔵 DashboardService.getDashboardData() appelé avec serviceId: 1
🔵 API Base URL: http://localhost:5239
🔵 Appel API: GET /api/structure/statistiques
✅ Statistiques reçues: {nombrePoles: 2, nombreServices: 10, ...}
✅ Données reçues du backend: {structureStats: {...}, planningOverview: {...}, staff: [...]}
✅ Données réelles reçues, appel applyRealData()
🟢 applyRealData() appelé avec data: {...}
```

### 5. Vérifier l'Onglet Network

Dans les DevTools, onglet **Network** :
- Filtrez par **XHR** ou **Fetch**
- Vous devriez voir 3 appels :
  1. `statistiques` → Status 200
  2. `overview` → Status 200
  3. `staff` → Status 200

---

## ❌ Si vous voyez encore les données mock

### Scénario A : Le backend n'est pas contacté

**Symptôme** : Aucun appel dans l'onglet Network, message "Fallback vers mock"

**Solution** :
```powershell
# Vérifier que le backend tourne
Invoke-WebRequest -Uri "http://localhost:5239/api/structure/statistiques"
```

Si erreur → Redémarrez le backend :
```powershell
cd Backend
dotnet run
```

### Scénario B : Erreur CORS

**Symptôme** : Console affiche "CORS policy blocked"

**Solution** : Vérifier `Program.cs` ligne 27 :
```csharp
.WithOrigins("http://localhost:4200", "https://localhost:4200")
```

### Scénario C : Cache navigateur

**Symptôme** : Code modifié mais pas d'effet

**Solution** :
1. **Hard Refresh** : Ctrl + Shift + R (ou Ctrl + F5)
2. **Vider le cache** :
   - DevTools → Network → Cocher "Disable cache"
   - Application → Clear storage → Clear site data

### Scénario D : Le frontend n'a pas été redémarré

**Symptôme** : Pas de logs avec les émojis 🟢 🔵 ✅

**Solution** : **OBLIGATOIRE** - Redémarrer `ng serve` :
```powershell
# Arrêter (Ctrl+C)
# Puis relancer :
cd Front
ng serve
```

---

## 🧪 Page de Test Standalone

J'ai créé un fichier de test HTML pour vérifier la connexion backend sans Angular :

### Ouvrir le test :
```powershell
cd Front
Start-Process test-dashboard-api.html
```

Ou ouvrez manuellement `Front/test-dashboard-api.html` dans votre navigateur.

Cette page teste directement les 4 endpoints et affiche les résultats.

---

## 📊 Données Attendues dans le Dashboard

### Avec votre base de données actuelle :

**Statistiques** (devraient afficher) :
- Pôles : **2**
- Services : **10**  
- Utilisateurs : **50**

**Planning Overview** :
- Affichage des affectations de la semaine
- Taux d'occupation calculé
- Conflits détectés (si existants)

**Personnel** :
- Liste des 10 premiers utilisateurs
- Statuts (disponible/indisponible/congés)

---

## 🔧 Commandes Utiles

### Vérifier que le backend tourne
```powershell
Get-Process | Where-Object {$_.ProcessName -eq "Backend"}
```

### Tester un endpoint directement
```powershell
Invoke-WebRequest -Uri "http://localhost:5239/api/structure/statistiques" | ConvertFrom-Json
```

### Voir les logs backend
Les logs s'affichent dans le terminal où vous avez lancé `dotnet run`

### Redémarrer complètement l'environnement
```powershell
# 1. Arrêter tout
Stop-Process -Name "Backend" -Force
# Ctrl+C dans le terminal Angular

# 2. Redémarrer
cd Backend
dotnet run    # Terminal 1

cd Front
ng serve      # Terminal 2
```

---

## 📝 Checklist de Diagnostic

Cochez au fur et à mesure :

- [ ] Backend démarré et accessible sur http://localhost:5239
- [ ] Test manuel de l'API réussi (`Invoke-WebRequest`)
- [ ] Frontend redémarré après modifications du code
- [ ] Navigateur ouvert sur http://localhost:4200
- [ ] DevTools ouvert (F12) → Onglet Console
- [ ] Cache navigateur vidé (Ctrl + Shift + R)
- [ ] Connexion à l'application réussie
- [ ] Navigation vers Dashboard effectuée
- [ ] Console affiche les logs 🟢 🔵 ✅
- [ ] Onglet Network montre 3 requêtes XHR réussies
- [ ] Dashboard affiche les vraies données (2 pôles, 10 services, 50 utilisateurs)

---

## 💡 Si Tout Échoue

1. **Fermez tout** (navigateur inclus)
2. Supprimez le dossier `Front/node_modules/.cache`
3. Redémarrez backend et frontend
4. Ouvrez un **nouvel onglet de navigation privée** (Ctrl + Shift + N)
5. Testez dans cet onglet privé

---

## 📞 Informations de Contact pour Support

Si le problème persiste, fournissez :
1. **Copie de la console** (messages avec 🟢 🔵 ✅ ❌)
2. **Capture d'écran de l'onglet Network**
3. **Logs du terminal backend**
4. **Version de votre navigateur**

---

✨ **Le dashboard devrait maintenant afficher vos données réelles !**
