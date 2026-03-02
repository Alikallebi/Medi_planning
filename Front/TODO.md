# TODO: Fix accessibility issues - Buttons must have discernible text

## Task
Fix "Buttons must have discernible text: Element has no title attribute" errors by adding title attributes to icon-only buttons.

## Files Analysis:

### ✅ Already Fixed (have title and aria-label):
- `equipe.component.html` - edit/delete buttons have proper accessibility
- `service.component.html` - edit/delete buttons have proper accessibility  
- `pole.component.html` - edit/delete buttons have proper accessibility
- `horaires.component.html` - edit/delete buttons have proper accessibility

### ❌ Needs Fix (missing title attribute):

1. **staff.component.html** - Edit and Delete buttons missing title/aria-label
   - Button with icon="pi pi-pencil" (line ~67)
   - Button with icon="pi pi-trash" (line ~71)

2. **dashboard.component.html** - Search button missing title/aria-label
   - Button with icon="pi pi-search" in products table (line ~79)
   - Button with icon="pi pi-ellipsis-v" menu button (may need title)

## Fix Plan:
1. Add title="Modifier" and aria-label="Modifier staff" to edit button in staff.component.html
2. Add title="Supprimer" and aria-label="Supprimer staff" to delete button in staff.component.html
3. Add title and aria-label to dashboard search button

