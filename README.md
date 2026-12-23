# 3D Molecular Visualization Tool

An interactive, browser-based molecular visualization tool built with JavaScript and [3Dmol.js](https://github.com/3dmol/3Dmol.js).

The application allows users to load protein structures in PDB format, explore them in 3D, inspect molecular information, measure distances between atoms, and perform basic ligand-focused visual analysis.

## Features

### Molecular Structure Visualization
- Load molecular structures using a PDB ID.
- Upload a local PDB file.
- Switch between five visualization styles: Cartoon, Sphere, Stick, Line, and Surface.

### Molecular Information and Interaction
- Display basic molecular structure statistics.
- Hover over atoms to inspect atom information.
- Select atoms to highlight them in the viewer.

### Distance Measurement
- Select two atoms to measure the distance between them.
- Display the measured distance.
- Clear distance measurements and their associated highlights.

### Ligand Analysis
- Detect and display ligand information when a ligand is present.
- Show and highlight the ligand.
- Visualize the surrounding binding pocket.
- Display potential hydrogen-bond candidates based on structural and distance-based filtering.
- Clear ligand-analysis graphics independently of distance-measurement graphics.

### State and Error Handling
- Handle invalid PDB IDs and malformed local PDB files with error feedback.
- Reset relevant analysis state when switching molecular structures.
- Preserve applicable interaction and measurement states when changing visualization styles.

## Screenshots

### Main View

![Main view](screenshots/01-main-view.png)

### Ligand and Hydrogen Bond Visualization

![Ligand and hydrogen bond visualization](screenshots/02-ligand-hydrogen-bond-visualization.png)

### Ligand and Hydrogen Bond Analysis

![Ligand information and potential hydrogen-bond candidates](screenshots/03-ligand-hydrogen-bond-analysis.png)

### Distance Measurement

![Distance measurement](screenshots/04-distance-measurement.png)

## Technology Stack

- JavaScript
- HTML5
- CSS3
- [3Dmol.js](https://github.com/3dmol/3Dmol.js) (v2.5.5)

## Getting Started

### Prerequisites

- A modern web browser.
- Visual Studio Code is recommended.
- The Live Server extension for Visual Studio Code is recommended.

### Run Locally

**Option 1: Using VS Code Live Server (recommended)**

1. Open this project folder in Visual Studio Code.
2. Install the **Live Server** extension if it is not already installed.
3. Open `index.html`.
4. Right-click inside the editor and select **Open with Live Server**.
5. The application will open in your browser.

**Option 2: Open the HTML file directly**

1. Open the project folder.
2. Double-click `index.html` to open it in a modern browser.

## Project Structure

```text
3D-Molecular-Visualization/
├── index.html
├── style.css
├── viewer.js
├── 3Dmol-min.js
├── 3Dmol-min.js.LICENSE.txt
├── THIRD_PARTY_NOTICES
├── README.md
├── LICENSE
└── screenshots/
```

The `screenshots/` directory contains screenshots of the application in use.

## Notes and Limitations

- Hydrogen-bond visualizations represent **potential candidates** identified through structural and distance-based filtering. They should not be interpreted as experimentally confirmed hydrogen bonds.
- This project is intended for interactive molecular visualization and exploratory analysis. It is not a replacement for specialized computational chemistry, molecular dynamics, or experimental validation tools.
- The application depends on the bundled 3Dmol.js library. Its third-party licensing information is provided separately in `THIRD_PARTY_NOTICES` and `3Dmol-min.js.LICENSE.txt`.

## Acknowledgements

This project uses [3Dmol.js](https://github.com/3dmol/3Dmol.js), an open-source molecular visualization library. See `THIRD_PARTY_NOTICES` for applicable third-party license information.
