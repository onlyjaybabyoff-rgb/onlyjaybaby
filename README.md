# onlyjaybaby

Site officiel d'onlyjaybaby : le nouveau single **Sur moi** (23 octobre 2026), **Making peace** (15 octobre 2026), le clip animé, **Life**, la galerie et le contact.

Site statique : `index.html` et ses médias, sans étape de construction. Ouvrir `index.html` via un serveur (par exemple GitHub Pages ou Vercel) plutôt qu'en double-cliquant, pour que le son du clip animé fonctionne.

## Carte des concerts souhaités

Les fans envoient leur ville en message Instagram (ou par e-mail). Pour les afficher sur la carte, modifie `concerts.json` sur GitHub (icône crayon), puis « Commit changes » :

```json
{
  "maj": "15 décembre 2026",
  "villes": [
    { "ville": "Lyon", "demandes": 12 },
    { "ville": "Fort-de-France", "demandes": 5 },
    { "ville": "Montréal", "demandes": 2, "lat": 45.50, "lon": -73.57 }
  ]
}
```

- `demandes` : le nombre de messages reçus pour cette ville.
- Les grandes villes de France, Belgique, Suisse, Luxembourg et des DOM sont déjà connues du site. Pour une autre ville, ajoute `lat` et `lon` ; hors de la carte, elle apparaît quand même dans le classement.
- Pas de virgule après le dernier élément d'une liste.
