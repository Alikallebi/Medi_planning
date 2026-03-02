# 🎨 Export PDF Design Moderne - CLINISYSY

## 📋 Vue d'ensemble

Nouvelle fonctionnalité d'export HTML moderne avec design médical professionnel pour les plannings CLINISYSY. Le template HTML/CSS peut être utilisé directement ou converti en PDF avec des outils tiers.

---

## ✨ Caractéristiques du Design

### 🎨 Palette de Couleurs
- **Bleu médical principal** : `#0066A0` / `#2C3E50`
- **Arrière-plan** : `#F8FAFC` / `#F5F7FA`
- **Succès** : `#27AE60` (validations)
- **Alertes** : `#E67E22` (warnings)
- **Texte** : `#34495E` / `#2C3E50`

### 🖋️ Typographie
- **Police** : Inter, Roboto, Arial (sans-serif)
- **Titre principal** : 18pt, gras
- **Sous-titres** : 11-12pt, semi-gras
- **Tableau** : 10pt

### 📊 Éléments Clés
✅ Header avec logo et informations service  
✅ 4 cartes KPI (Affectations, Personnel, Temporaire, Taux d'occupation)  
✅ Tableau avec lignes alternées et badges de type de poste  
✅ Légende visuelle des types de postes  
✅ Zone de signatures (Chef service, RH, Cadre)  
✅ Pied de page avec date et confidentialité  

---

## 🚀 Utilisation

### 1️⃣ Export HTML via API

**Endpoint** : `GET /api/planning/export`

**Paramètres** :
```
serviceId    : ID du service (requis)
serviceName  : Nom du service (optionnel)
weekStart    : Date de début (YYYY-MM-DD)
weekEnd      : Date de fin (optionnel)
format       : "html" (nouveau), "pdf", "csv", "excel"
```

**Exemple d'appel** :
```bash
curl "http://localhost:5000/api/planning/export?serviceId=S001&serviceName=Cardiologie&weekStart=2026-03-03&format=html"
```

**Réponse JSON** :
```json
{
  "fileName": "planning-S001-20260303.html",
  "content": "<!DOCTYPE html>...",
  "mimeType": "text/html",
  "isBase64": false
}
```

### 2️⃣ Utilisation Frontend (Angular)

**Service TypeScript** :
```typescript
export class PlanningExportService {
  constructor(private http: HttpClient) {}

  exportPlanningHtml(serviceId: string, weekStart: string): Observable<any> {
    const params = new HttpParams()
      .set('serviceId', serviceId)
      .set('weekStart', weekStart)
      .set('format', 'html');

    return this.http.get('/api/planning/export', { params });
  }

  downloadHtml(serviceId: string, weekStart: string): void {
    this.exportPlanningHtml(serviceId, weekStart).subscribe({
      next: (response) => {
        const blob = new Blob([response.content], { type: 'text/html' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = response.fileName;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => console.error('Export failed', err)
    });
  }

  previewHtml(serviceId: string, weekStart: string): void {
    this.exportPlanningHtml(serviceId, weekStart).subscribe({
      next: (response) => {
        const newWindow = window.open('', '_blank');
        newWindow?.document.write(response.content);
        newWindow?.document.close();
      }
    });
  }
}
```

**Composant Angular** :
```typescript
export class PlanningExportComponent {
  constructor(private exportService: PlanningExportService) {}

  onExportHtml(): void {
    this.exportService.downloadHtml('S001', '2026-03-03');
  }

  onPreviewHtml(): void {
    this.exportService.previewHtml('S001', '2026-03-03');
  }
}
```

**Template HTML** :
```html
<button (click)="onPreviewHtml()" class="btn btn-primary">
  👁️ Prévisualiser Planning
</button>
<button (click)="onExportHtml()" class="btn btn-success">
  📥 Télécharger HTML
</button>
```

---

## 🖨️ Conversion HTML → PDF

### Option 1 : wkhtmltopdf (Serveur)

**Installation** :
```bash
# Windows
choco install wkhtmltopdf

# Ubuntu/Debian
sudo apt-get install wkhtmltopdf

# macOS
brew install wkhtmltopdf
```

**Utilisation C#** :
```csharp
using System.Diagnostics;

public async Task<byte[]> ConvertHtmlToPdf(string htmlContent)
{
    var htmlFile = Path.GetTempFileName() + ".html";
    var pdfFile = Path.GetTempFileName() + ".pdf";
    
    await File.WriteAllTextAsync(htmlFile, htmlContent);
    
    var process = new Process
    {
        StartInfo = new ProcessStartInfo
        {
            FileName = "wkhtmltopdf",
            Arguments = $"--page-size A4 --orientation Landscape \"{htmlFile}\" \"{pdfFile}\"",
            RedirectStandardOutput = true,
            UseShellExecute = false,
            CreateNoWindow = true
        }
    };
    
    process.Start();
    await process.WaitForExitAsync();
    
    var pdfBytes = await File.ReadAllBytesAsync(pdfFile);
    
    File.Delete(htmlFile);
    File.Delete(pdfFile);
    
    return pdfBytes;
}
```

### Option 2 : Puppeteer (Node.js)

**Installation** :
```bash
npm install puppeteer
```

**Script Node.js** :
```javascript
const puppeteer = require('puppeteer');
const fs = require('fs');

async function htmlToPdf(htmlPath, pdfPath) {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  const html = fs.readFileSync(htmlPath, 'utf8');
  await page.setContent(html, { waitUntil: 'networkidle0' });
  
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    landscape: true,
    printBackground: true,
    margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' }
  });
  
  await browser.close();
  console.log(`PDF généré: ${pdfPath}`);
}

// Utilisation
htmlToPdf('planning.html', 'planning.pdf');
```

### Option 3 : Navigateur (côté client)

**JavaScript natif** :
```javascript
function printPlanningToPdf() {
  fetch('/api/planning/export?serviceId=S001&weekStart=2026-03-03&format=html')
    .then(response => response.json())
    .then(data => {
      const printWindow = window.open('', '_blank');
      printWindow.document.write(data.content);
      printWindow.document.close();
      
      // Attendre le chargement complet
      printWindow.onload = () => {
        printWindow.print();
      };
    });
}
```

**Angular avec jsPDF (alternative)** :
```typescript
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

async convertToPdf(htmlContent: string): Promise<void> {
  const container = document.createElement('div');
  container.innerHTML = htmlContent;
  document.body.appendChild(container);
  
  const canvas = await html2canvas(container, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff'
  });
  
  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF('landscape', 'mm', 'a4');
  const imgWidth = 297; // A4 landscape width
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  
  pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
  pdf.save('planning.pdf');
  
  document.body.removeChild(container);
}
```

---

## 🎯 Personnalisation du Template

### Modifier les couleurs
Éditez `PlanningExportTemplate.html` :
```css
/* Changer la couleur principale */
.logo, .header { background: #YOUR_COLOR; }
thead { background: linear-gradient(135deg, #YOUR_COLOR, #2C3E50); }
```

### Ajouter un logo
```html
<div class="logo">
  <img src="data:image/png;base64,YOUR_BASE64_IMAGE" alt="Logo" />
</div>
```

### Modifier les statistiques
Dans `PlanningStore.Exports.cs`, méthode `ExportHtmlAsync` :
```csharp
var customStats = new {
    TotalAssignments = rows.Count,
    ActiveStaff = activeStaff,
    // Ajoutez vos propres statistiques ici
};
```

---

## 📱 Responsive Design

Le template est responsive avec points de rupture :
- **Desktop** : > 768px (4 cartes KPI, tableau complet)
- **Tablette** : 768px (2x2 cartes KPI)
- **Mobile** : < 768px (cartes empilées)

Pour imprimer sur mobile :
```css
@media print {
  .stats { grid-template-columns: repeat(2, 1fr); }
  table { font-size: 8pt; }
}
```

---

## 🔧 Dépannage

### Le template HTML n'est pas trouvé
**Erreur** : Template file not found

**Solution** : Le fichier `PlanningExportTemplate.html` doit être dans le dossier `Backend/Planning/`. Si le fichier n'existe pas, le système utilisera le template intégré (version simplifiée).

### Les couleurs ne s'impriment pas
**Solution** : Activez "Imprimer les couleurs d'arrière-plan" dans les paramètres d'impression du navigateur, ou utilisez Puppeteer avec `printBackground: true`.

### Les caractères accentués sont mal affichés
**Solution** : Vérifiez que l'encodage UTF-8 est bien utilisé :
```csharp
await File.WriteAllTextAsync(path, html, Encoding.UTF8);
```

---

## 📊 Comparaison des formats d'export

| Format | Taille | Qualité | Modifiable | Imprimable | 
|--------|--------|---------|------------|------------|
| **HTML** | ⭐⭐⭐ Petit | ⭐⭐⭐⭐⭐ Excellente | ✅ Oui | ✅ Oui (navigateur) |
| **PDF** | ⭐⭐⭐⭐ Moyen | ⭐⭐⭐⭐ Très bonne | ❌ Non | ✅ Oui (natif) |
| **Excel** | ⭐⭐ Grand | ⭐⭐⭐ Bonne | ✅ Oui | ⚠️ Via Excel |
| **CSV** | ⭐⭐⭐⭐⭐ Très petit | ⭐⭐ Basique | ✅ Oui | ❌ Non |

---

## 🎓 Exemples d'utilisation

### Cas 1 : Export hebdomadaire automatisé
```csharp
// Générer un rapport hebdomadaire tous les lundis
public async Task GenerateWeeklyReport(string serviceId)
{
    var monday = DateTime.Today.AddDays(-(int)DateTime.Today.DayOfWeek + 1);
    var (fileName, content) = await _planningStore.ExportHtmlAsync(
        serviceId, 
        $"Service {serviceId}", 
        monday
    );
    
    await _emailService.SendReportAsync(content, fileName);
}
```

### Cas 2 : Impression batch de tous les services
```csharp
public async Task PrintAllServicesPlanning(DateTime weekStart)
{
    var services = new[] { "S001", "S002", "S003" };
    
    foreach (var serviceId in services)
    {
        var (fileName, html) = await _planningStore.ExportHtmlAsync(
            serviceId, 
            $"Service {serviceId}", 
            weekStart
        );
        
        var pdf = await ConvertHtmlToPdf(html);
        await File.WriteAllBytesAsync($"output/{fileName}.pdf", pdf);
    }
}
```

---

## 📚 Ressources

- **Template HTML** : `Backend/Planning/PlanningExportTemplate.html`
- **Logic C#** : `Backend/Planning/PlanningStore.Exports.cs`
- **API Endpoint** : `Backend/Program.cs` (ligne ~407)

---

## 📞 Support

Pour toute question ou personnalisation :
1. Consultez le code source dans `PlanningStore.Exports.cs`
2. Modifiez le template HTML selon vos besoins
3. Testez avec l'endpoint `/api/planning/export?format=html`

---

**✅ Le nouvel export HTML est maintenant disponible !**

**Commandes rapides** :
```bash
# Test de l'export HTML
curl "http://localhost:5000/api/planning/export?serviceId=S001&weekStart=2026-03-03&format=html" -o planning.html

# Ouvrir dans le navigateur
start planning.html  # Windows
open planning.html   # macOS
xdg-open planning.html  # Linux
```
