DTT App - Custom Categories Update

1. Back up your current DTT App/src/main.tsx.
2. Copy this folder's main.tsx to D:\DTT App\src\main.tsx (replace the existing file).
3. In VS Code, run npm.cmd run build and npm.cmd run dev.
4. In Stimulus library, type a category name and click + Create category.
5. Choose Category for new images before uploading. Filenames starting with a matching category name are automatically assigned to that category; otherwise the chosen upload category is used.
6. Existing imported images can be reassigned using their category dropdown.

This update uses the existing IndexedDB/localStorage prototype. No native iOS storage or backup is added. Do not use identifiable client data.
