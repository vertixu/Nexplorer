## Packages
date-fns | Used for formatting file modification dates human-readably
clsx | Used for conditional class merging
tailwind-merge | Used for tailwind class merging

## Notes
- The application uses a glassmorphism aesthetic inspired by Windows 11 but modernized.
- Navigation history (Back/Forward) is maintained in local component state to simulate a native app feel.
- Theme settings (light/dark) are fetched from the API and applied to the HTML document root.
- GET endpoints with inputs (like /api/files) expect parameters as URL query strings.
- POST/DELETE endpoints expect JSON bodies.
