/****************************************
 * Viewer Initialization
 ****************************************/


let viewer = $3Dmol.createViewer(
    "viewer",
    {
        backgroundColor:"white"
    }
);



/****************************************
 * Global Viewer State
 ****************************************/


// Current protein display style
// cartoon / sphere / stick / line
let currentStyle = "cartoon";


// Current visualization mode
// default / ligand / surface / highlightLigand
let currentViewMode = "default";


// Current loaded PDB ID
let currentPDB = "1YCR";



// Currently selected atom
let selectedAtom = null;



/****************************************
 * Distance Measurement State
 ****************************************/


// Whether distance measurement mode is active
let measureMode = false;


// Atoms selected for distance calculation
let measureAtoms = [];
let lastMeasuredAtoms = [];


// 3Dmol distance shape object
let distanceShape = null;

// Stores temporary shapes created by Ligand Analysis.
let analysisShapes = [];


// Removes only Ligand Analysis shapes,
// preserving distance measurement shapes.
function clearAnalysisShapes(){

    analysisShapes.forEach(function(shape){

        viewer.removeShape(shape);

    });

    analysisShapes = [];

}

/****************************************
 * Ligand Atom Selection
 ****************************************/

function getLigandAtoms(){

    let model = viewer.getModel();

    if(!model){
        return [];
    }

    // Common water residue names
    const waterResidues = [
        "HOH",
        "WAT",
        "H2O",
        "DOD"
    ];

    // Common standalone ions and inorganic components
    const excludedResidues = [
        "NA",
        "CL",
        "MG",
        "CA",
        "ZN",
        "FE",
        "K",
        "CU",
        "MN",
        "CO",
        "NI",
        "CD",
        "HG",
        "SO4",
        "PO4"
    ];

    let atoms = model.selectedAtoms({
        hetflag:true
    });

    return atoms.filter(function(atom){

        let residueName = (atom.resn || "").trim().toUpperCase();

        if(waterResidues.includes(residueName)){
            return false;
        }

        if(excludedResidues.includes(residueName)){
            return false;
        }

        return true;

    });

}
// Tracks the latest load request to ignore outdated asynchronous callbacks.
let loadRequestId = 0;





// Reset transient interaction state before replacing the current structure.
function resetViewerState(){
    selectedAtom = null;
    measureMode = false;
    measureAtoms = [];
    lastMeasuredAtoms = [];
    analysisShapes = [];
    distanceShape = null;
    currentViewMode = "default";
}

// Load a PDB structure from the RCSB PDB using its identifier.

async function loadMolecule(){

    const pdbID = document.getElementById("pdbInput").value.trim().toUpperCase();

    if(!pdbID){
        alert("Please enter a PDB ID.");
        return;
    }

    const requestId = ++loadRequestId;

    document.getElementById("atomInfo").innerHTML = "Loading structure...";

    try{

        // Download the PDB file without clearing the current viewer.
        const response = await fetch(
            "https://files.rcsb.org/download/" +
            encodeURIComponent(pdbID) + ".pdb"
        );

        if(!response.ok){
            throw new Error("PDB ID not found or download failed.");
        }

        const pdbText = await response.text();

        // Ignore outdated requests.
        if(requestId !== loadRequestId){
            return;
        }

        // Validate atom records before replacing the current structure.
        const lines = pdbText.split(/\r?\n/);

        const validAtomRecords = lines.filter(function(line){

            const recordName = line.substring(0, 6);

            if(recordName !== "ATOM  " && recordName !== "HETATM"){
                return false;
            }

            const x = parseFloat(line.substring(30, 38));
            const y = parseFloat(line.substring(38, 46));
            const z = parseFloat(line.substring(46, 54));

            return Number.isFinite(x) &&
                   Number.isFinite(y) &&
                   Number.isFinite(z);
        });

        if(validAtomRecords.length === 0){
            throw new Error("No valid atom records found in the PDB file.");
        }

        // The new structure is ready to load.
        // Only now clear the previous structure.
        resetViewerState();
        viewer.clear();
        resetMoleculeInfo();

        const model = viewer.addModel(pdbText, "pdb");

        if(!model || model.selectedAtoms({}).length === 0){
            viewer.clear();
            resetMoleculeInfo();

            document.getElementById("atomInfo").innerHTML =
                "Unable to parse the downloaded PDB structure.";

            alert("Unable to load this PDB structure.");
            return;
        }

        currentPDB = pdbID;

        document.getElementById("currentPDB").innerHTML = pdbID;
        document.getElementById("statusPDB").innerHTML = pdbID;
        document.getElementById("statusMode").innerHTML = "Default";

        applyCurrentStyle(model);
        enableAtomInteraction();
        viewer.zoomTo();
        viewer.render();
        updateMoleculeInfo(model);

        document.getElementById("atomInfo").innerHTML =
            "Move mouse over atom";

    }catch(error){

        // Ignore errors belonging to an outdated request.
        if(requestId !== loadRequestId){
            return;
        }

        console.error("PDB loading error:", error);

        document.getElementById("atomInfo").innerHTML =
            "Unable to load " + pdbID +
            ". The previous structure has been retained.";

        alert(
            "Unable to load PDB structure: " + pdbID +
            "\nPlease check the PDB ID or your network connection."
        );
    }
}


/****************************************
 * Atom Interaction
 ****************************************/

function enableAtomInteraction(){

    viewer.setHoverable(
        {},
        true,
        function(atom){
            if(atom && !measureMode && selectedAtom == null){
                document.getElementById("atomInfo").innerHTML =
                    "<h3>Atom Information</h3>" +
                    "Element: " + atom.elem + "<br>" +
                    "Atom: " + atom.atom + "<br>" +
                    "Residue: " + atom.resn + atom.resi + "<br>" +
                    "Chain: " + atom.chain;
            }
        },
        function(){
            if(!measureMode && selectedAtom == null){
                document.getElementById("atomInfo").innerHTML =
                    "<h3>Atom Information</h3>Move mouse over atom";
            }
        }
    );

    viewer.setClickable(
        {},
        true,
        function(atom){
            if(!atom){
                return;
            }

            if(measureMode){
                handleMeasureClick(atom);
                return;
            }

            selectedAtom = atom;
            viewer.setStyle(
                {serial: atom.serial},
                {sphere: {color: "yellow", radius: 0.8}}
            );
            viewer.render();

            document.getElementById("atomInfo").innerHTML =
                "<h3>Selected Atom</h3>" +
                "Element: " + atom.elem + "<br>" +
                "Atom: " + atom.atom + "<br>" +
                "Residue: " + atom.resn + atom.resi + "<br>" +
                "Chain: " + atom.chain + "<br>" +
                "Position: (" + atom.x.toFixed(2) + ", " +
                atom.y.toFixed(2) + ", " + atom.z.toFixed(2) + ")";
        }
    );
}


function loadPDBFile(){

    const file = document.getElementById("pdbFile").files[0];

    if(!file){
        alert("Please select a PDB file!");
        return;
    }

    // Check whether the selected file is empty.
    if(file.size === 0){
        alert("The selected PDB file is empty.");
        return;
    }

    const requestId = ++loadRequestId;
    const reader = new FileReader();

    reader.onload = function(event){

        // Ignore a file read that is no longer the latest load request.
        if(requestId !== loadRequestId){
            return;
        }

        const pdbText = event.target.result;

        // Validate PDB atom records before clearing the current viewer.
        const lines = pdbText.split(/\r?\n/);
        const validAtomRecords = lines.filter(function(line){

            const recordName = line.substring(0, 6);

            if(recordName !== "ATOM  " && recordName !== "HETATM"){
                return false;
            }

            // PDB coordinates occupy columns 31-54.
            const x = parseFloat(line.substring(30, 38));
            const y = parseFloat(line.substring(38, 46));
            const z = parseFloat(line.substring(46, 54));

            return Number.isFinite(x) &&
                   Number.isFinite(y) &&
                   Number.isFinite(z);
        });

        if(validAtomRecords.length === 0){
            alert("Invalid PDB file: no valid atom records or coordinates found.");
            return;
        }

        // Only reset the viewer after the file passes basic validation.
        resetViewerState();
        viewer.clear();
        resetMoleculeInfo();

        const model = viewer.addModel(pdbText, "pdb");

        if(!model || model.selectedAtoms({}).length === 0){
            viewer.clear();
            resetMoleculeInfo();
            document.getElementById("atomInfo").innerHTML =
                "Unable to read this PDB file.";

            alert("Unable to load the selected PDB file. Please check its format.");
            return;
        }

        currentPDB = file.name;

        applyCurrentStyle(model);
        enableAtomInteraction();
        viewer.zoomTo();
        viewer.render();
        updateMoleculeInfo(model);

        const fileName = file.name.replace(/\.pdb$/i, "");

        document.getElementById("currentPDB").innerHTML =
            fileName + " (Local File)";

        document.getElementById("statusPDB").innerHTML =
            fileName + " (Local File)";

        document.getElementById("statusMode").innerHTML = "Default";
        document.getElementById("atomInfo").innerHTML = "Move mouse over atom";
    };

    reader.onerror = function(){
        if(requestId === loadRequestId){
            document.getElementById("atomInfo").innerHTML =
                "Failed to read the selected PDB file.";

            alert("Failed to read the selected PDB file.");
        }
    };

    reader.readAsText(file);
}


/****************************************
 * Atom Interaction
 ****************************************/

function changeStyle(style){

    currentStyle = style;

    currentViewMode = "default";

    viewer.removeAllSurfaces();


    let styleName =
    style.charAt(0).toUpperCase() + style.slice(1);


    document.getElementById("currentStyle").innerHTML =
    styleName;

    document.getElementById("statusStyle").innerHTML =
    styleName;

    viewer.setStyle(
        {},
        {}
    );


    if(style=="cartoon"){


        viewer.setStyle(
            {},
            {
                cartoon:{
                    color:"spectrum"
                }
            }
        );


    }


    else if(style=="sphere"){


        viewer.setStyle(
            {},
            {
                sphere:{
                    scale:0.3
                }
            }
        );


    }


    else if(style=="stick"){


        viewer.setStyle(
            {},
            {
                stick:{
                    radius:0.15
                }
            }
        );


    }


    else if(style=="line"){


        viewer.setStyle(
            {},
            {
                line:{}
            }
        );


    }

    else if(style=="surface"){


    currentViewMode = "surface";


    viewer.setStyle(
        {},
        {
            cartoon:{
                color:"spectrum"
            }
        }
    );


    viewer.addSurface(
        $3Dmol.SurfaceType.VDW,
        {
            opacity:0.45,
            color:"white"
        }
    );


}

    restoreMeasuredAtomHighlights();
    viewer.render();


}

/****************************************
 * View State Management
 ****************************************/

/****************************************
 * Restore Measured Atom Highlights
 ****************************************/


function restoreMeasuredAtomHighlights(){

    if(!lastMeasuredAtoms || lastMeasuredAtoms.length !== 2){
        return;
    }

    viewer.setStyle(
        {serial:lastMeasuredAtoms[0].serial},
        {sphere:{color:"yellow",radius:0.8}}
    );

    viewer.setStyle(
        {serial:lastMeasuredAtoms[1].serial},
        {sphere:{color:"blue",radius:0.8}}
    );

}


function applyCurrentView(){

    viewer.removeAllSurfaces();





    if(currentViewMode=="default"){


    if(currentStyle=="cartoon"){


        viewer.setStyle(
            {},
            {
                cartoon:{
                    color:"spectrum"
                }
            }
        );


    }


    else if(currentStyle=="sphere"){


        viewer.setStyle(
            {},
            {
                sphere:{
                    scale:0.3
                }
            }
        );


    }


    else if(currentStyle=="stick"){


        viewer.setStyle(
            {},
            {
                stick:{
                    radius:0.15
                }
            }
        );


    }


    else if(currentStyle=="line"){


        viewer.setStyle(
            {},
            {
                line:{}
            }
        );


    }

    else if(currentStyle=="surface"){

    viewer.setStyle(
        {},
        {
            cartoon:{
                color:"spectrum"
            }
        }
    );

    viewer.addSurface(
        $3Dmol.SurfaceType.VDW,
        {
            opacity:0.45,
            color:"white"
        }
    );

}


}



    else if(currentViewMode=="ligand"){


        viewer.setStyle(
            {
                hetflag:false
            },
            {
                cartoon:{
                    color:"spectrum"
                }
            }
        );


        


      viewer.setStyle(
        {
            resn:true
        },
        {
            stick:{
                radius:0.25,
                color:"orange"
            }
        }
    );


}  

else if(currentViewMode=="surface"){


    viewer.setStyle(
        {},
        {
            cartoon:{
                color:"spectrum"
            }
        }
    );


    viewer.addSurface(
        $3Dmol.SurfaceType.VDW,
        {
            opacity:0.45,
            color:"white"
        }
    );


}

else if(currentViewMode=="highlightLigand"){

    // Clear previous styles
    viewer.setStyle(
        {},
        {}
    );

    // Protein background
    viewer.setStyle(
        {
            hetflag:false
        },
        {
            cartoon:{
                color:"lightgrey",
                opacity:0.2
            }
        }
    );

    // Highlight ligand
    viewer.setStyle(
        {
            hetflag:true
        },
        {
            stick:{
                radius:0.3,
                color:"orange"
            }
        }
    );

}



    restoreMeasuredAtomHighlights();

    viewer.render();


}

function highlightStructure(type){


    let model =
    viewer.getModel();

    let normalStyle = {};
    let helixStyle = {};
    let sheetStyle = {};

    if(currentStyle=="cartoon"){


    normalStyle = {

        cartoon:{
            color:"lightgrey"
        }

    };


    helixStyle = {

        cartoon:{
            color:"red"
        }

    };


    sheetStyle = {

        cartoon:{
            color:"yellow"
        }

    };


}


else if(currentStyle=="sphere"){


    normalStyle = {

        sphere:{
            scale:0.3,
            color:"lightgrey"
        }

    };


    helixStyle = {

    sphere:{
        scale:0.3,
        color:"red"
    }

};


sheetStyle = {

    sphere:{
        scale:0.3,
        color:"yellow"
    }

};


}


else if(currentStyle=="stick"){


    normalStyle = {

        stick:{
            radius:0.15,
            color:"lightgrey"
        }

    };


    helixStyle = {

    stick:{
        radius:0.15,
        color:"red"
    }

};


sheetStyle = {

    stick:{
        radius:0.15,
        color:"yellow"
    }

};

}


else if(currentStyle=="line"){


    normalStyle = {

        line:{
            color:"lightgrey"
        }

    };


    helixStyle = {

    line:{
        color:"red"
    }

};


sheetStyle = {

    line:{
        color:"yellow"
    }

};


}



    // Clear current style

    viewer.setStyle(
        {},
        {}
    );



    // Highlight Helix

    if(type == "helix"){


        // Show all structure in a light color

        viewer.setStyle(
    {},
    normalStyle
);


        // Highlight Helix

       viewer.setStyle(
    {
        ss:"h"
    },
    helixStyle
);


    }



    // Highlight Sheet

    else if(type == "sheet"){


        // Show all structure in a light color

        viewer.setStyle(
    {},
    normalStyle
);

        // Highlight Sheet

        viewer.setStyle(
    {
        ss:"s"
    },
    sheetStyle
);


    }



    // Show All

    else if(type == "all"){


        applyCurrentStyle(model);


    }



    viewer.render();


}

function enableDistanceMeasurement(){


    measureMode = true;


    measureAtoms = [];


    document.getElementById("atomInfo").innerHTML =


    "<h3>Distance Measurement</h3>" +

    "Select first atom";


}

function handleMeasureClick(atom){


    measureAtoms.push(atom);

    if(measureAtoms.length == 1){


    document.getElementById("atomInfo").innerHTML =


    "<h3>Distance Measurement</h3>" +

    "Atom 1: " +

    atom.atom +

    "<br>" +

    "Residue: " +

    atom.resn +

    atom.resi +

    "<br><br>" +

    "Select second atom";

    viewer.setStyle(

    {
        serial:atom.serial
    },

    {
        sphere:{
            color:"yellow",
            radius:0.8
        }
    }

);


viewer.render();


    return;


}



    if(measureAtoms.length == 2){


        let atom1 = measureAtoms[0];

        let atom2 = measureAtoms[1];

        lastMeasuredAtoms = [atom1, atom2];

        viewer.setStyle(

    {
        serial:atom2.serial
    },

    {
        sphere:{
            color:"blue",
            radius:0.8
        }
    }

);


viewer.render();

        if(distanceShape){

    viewer.removeShape(distanceShape);

}



        let distance = Math.sqrt(

            Math.pow(atom1.x - atom2.x,2)

            +

            Math.pow(atom1.y - atom2.y,2)

            +

            Math.pow(atom1.z - atom2.z,2)

        );



        document.getElementById("atomInfo").innerHTML =


        "<h3>Distance Measurement</h3>" +

        "Atom 1: " +
        atom1.atom +
        "<br>" +

        "Residue: " +
        atom1.resn +
        atom1.resi +

        "<br><br>" +

        "Atom 2: " +
        atom2.atom +
        "<br>" +

        "Residue: " +
        atom2.resn +
        atom2.resi +

        "<br><br>" +

        "Distance: " +
        distance.toFixed(2) +
        " Å";

        distanceShape = viewer.addCylinder({

    start:{
        x:atom1.x,
        y:atom1.y,
        z:atom1.z
    },


    end:{
        x:atom2.x,
        y:atom2.y,
        z:atom2.z
    },


    radius:0.08,


    color:"red"

});


viewer.render();

        measureAtoms = [];


    }


}

function clearDistance(){


    // remove distance line

    if(distanceShape){


        viewer.removeShape(distanceShape);


        distanceShape = null;


    }



    // clear selected atoms

    measureAtoms = [];

    lastMeasuredAtoms = [];



    // exit measurement mode

    measureMode = false;



    // restore normal style

    let model = viewer.getModel();


    if(model){

        applyCurrentStyle(model);

    }



    viewer.render();



    document.getElementById("atomInfo").innerHTML =


    "<h3>Atom Information</h3>" +

    "Move mouse over atom";


}


function applyCurrentStyle(model){

    if(currentStyle=="cartoon"){

        model.setStyle(
            {},
            {
                cartoon:{
                    color:"spectrum"
                }
            }
        );

    }

    else if(currentStyle=="sphere"){

        model.setStyle(
            {},
            {
                sphere:{
                    scale:0.3
                }
            }
        );

    }

    else if(currentStyle=="stick"){

        model.setStyle(
            {},
            {
                stick:{
                    radius:0.15
                }
            }
        );

    }

    else if(currentStyle=="line"){

        model.setStyle(
            {},
            {
                line:{}
            }
        );

    }

    else if(currentStyle=="surface"){

    model.setStyle(
        {},
        {
            cartoon:{
                color:"spectrum"
            }
        }
    );

    viewer.removeAllSurfaces();

    viewer.addSurface(
        $3Dmol.SurfaceType.VDW,
        {
            opacity:0.45,
            color:"white"
        }
    );

}

}


/****************************************
 * Molecule Information
 ****************************************/

function updateMoleculeInfo(model){


    let atoms = model.selectedAtoms({});


    document.getElementById("atomCount").innerHTML =
    atoms.length;



    let residues = new Set();


    let chains = new Set();



    atoms.forEach(function(atom){


        residues.add(
            atom.resi
        );


        chains.add(
            atom.chain
        );


    });



    document.getElementById("residueCount").innerHTML =
    residues.size;



    document.getElementById("chainCount").innerHTML =
    chains.size;

    // Calculate molecule size

let xValues = atoms.map(atom => atom.x);
let yValues = atoms.map(atom => atom.y);
let zValues = atoms.map(atom => atom.z);


let sizeX =
Math.max(...xValues) - Math.min(...xValues);


let sizeY =
Math.max(...yValues) - Math.min(...yValues);


let sizeZ =
Math.max(...zValues) - Math.min(...zValues);



document.getElementById("sizeX").innerHTML =
sizeX.toFixed(2);


document.getElementById("sizeY").innerHTML =
sizeY.toFixed(2);


document.getElementById("sizeZ").innerHTML =
sizeZ.toFixed(2);

// Secondary Structure (Residue Level)


let structureMap = new Map();



atoms.forEach(function(atom){


    let key =
    atom.chain + "_" + atom.resi;


    if(!structureMap.has(key)){


        structureMap.set(
            key,
            atom.ss
        );


    }


});



let helix = 0;
let sheet = 0;
let loop = 0;

let ligands = new Set();



structureMap.forEach(function(ss){


    if(ss == "h"){

        helix++;

    }


    else if(ss == "s"){

        sheet++;

    }


    else{

        loop++;

    }


});


// Count Ligands


atoms.forEach(function(atom){


    if(atom.hetflag){


        if(
            atom.resn != "HOH" &&
            atom.resn != "WAT"
        ){


            ligands.add(
                atom.resn
            );


        }


    }


});


document.getElementById("ligandCount").innerHTML =
ligands.size;


document.getElementById("helixCount").innerHTML =
helix;


document.getElementById("sheetCount").innerHTML =
sheet;


document.getElementById("loopCount").innerHTML =
loop;
}

function resetMoleculeInfo(){


    document.getElementById("atomCount").innerHTML =
    "-";


    document.getElementById("residueCount").innerHTML =
    "-";


    document.getElementById("chainCount").innerHTML =
    "-";

    document.getElementById("ligandCount").innerHTML = "-";

    document.getElementById("helixCount").innerHTML = "-";

    document.getElementById("sheetCount").innerHTML = "-";

    document.getElementById("loopCount").innerHTML = "-";

    
    document.getElementById("sizeX").innerHTML =
    "-";


    document.getElementById("sizeY").innerHTML =
    "-";


    document.getElementById("sizeZ").innerHTML =
    "-";



}


/****************************************
 * View Control
 ****************************************/


function resetView(){

    viewer.zoomTo();

    viewer.render();

}


/****************************************
 * Atom Selection Control
 ****************************************/

function clearSelection(){

    selectedAtom = null;


    applyCurrentView();
    

    document.getElementById("atomInfo").innerHTML =
    "Move mouse over atom";


    viewer.render();


}

/****************************************
 * Ligand Visualization
 ****************************************/

function showLigand(){

    clearAnalysisShapes();

    currentViewMode="ligand";

    document.getElementById("statusMode").innerHTML =
    "Ligand";


    let model = viewer.getModel();

    let ligandAtoms =
    model.selectedAtoms({
        hetflag:true
    });


    if(ligandAtoms.length == 0){

        alert("No ligand found in this structure");

        return;

    }


    // Hide everything first

    viewer.setStyle(
        {},
        {}
    );


    // Show protein

viewer.setStyle(
    {
        hetflag:false
    },
    {
        cartoon:{
            color:"lightgrey",
            opacity:0.35
        }
    }
);


    // Show ligand

viewer.setStyle(
    {
        hetflag:true
    },
    {
        stick:{
            radius:0.25
        }
    }
);

    viewer.zoomTo(
    {
        hetflag:true
    }
);

viewer.zoom(
    1.5
);


// Restore distance measurement atom highlights

if(lastMeasuredAtoms.length === 2){

    viewer.setStyle(
        {serial: lastMeasuredAtoms[0].serial},
        {sphere: {color: "yellow", radius: 0.8}}
    );

    viewer.setStyle(
        {serial: lastMeasuredAtoms[1].serial},
        {sphere: {color: "blue", radius: 0.8}}
    );

}

viewer.render();

updateLigandInfo();


}

/****************************************
 * Ligand Visualization
 ****************************************/

function updateLigandInfo(){


    let model = viewer.getModel();


    let atoms = model.selectedAtoms({});


    let ligandAtoms = atoms.filter(function(atom){


        return (
    atom.resn &&
    atom.resn!="HOH" &&
    atom.resn!="WAT" &&
    atom.resn!="ALA" &&
    atom.resn!="ARG" &&
    atom.resn!="ASN" &&
    atom.resn!="ASP" &&
    atom.resn!="CYS" &&
    atom.resn!="GLN" &&
    atom.resn!="GLU" &&
    atom.resn!="GLY" &&
    atom.resn!="HIS" &&
    atom.resn!="ILE" &&
    atom.resn!="LEU" &&
    atom.resn!="LYS" &&
    atom.resn!="MET" &&
    atom.resn!="PHE" &&
    atom.resn!="PRO" &&
    atom.resn!="SER" &&
    atom.resn!="THR" &&
    atom.resn!="TRP" &&
    atom.resn!="TYR" &&
    atom.resn!="VAL"
);


    });



    if(ligandAtoms.length==0){


        document.getElementById("ligandInfo").innerHTML =

        "<h3>Ligand Information</h3>" +

        "No ligand";


        return;


    }



    let ligandName =
    ligandAtoms[0].resn;


    let residue =
    ligandAtoms[0].resi;



    document.getElementById("ligandInfo").innerHTML =


    "<h3>Ligand Information</h3>" +

    "Name: " +
    ligandName +

    "<br>" +

    "Atoms: " +
    ligandAtoms.length +

    "<br>" +

    "Residue: " +
    residue;


}

function highlightLigand(){

    clearAnalysisShapes();


    currentViewMode = "highlightLigand";

    let ligandAtoms =
    viewer.getModel().selectedAtoms({
        hetflag:true
    });


    if(ligandAtoms.length == 0){


        alert("No ligand found in this structure");


        currentViewMode = "default";


        document.getElementById("statusMode").innerHTML =
        "Default";


        return;


    }

    document.getElementById("statusMode").innerHTML =
    "Highlight Ligand";


    applyCurrentView();


}

function clearAnalysis(){


    currentViewMode="default";

    document.getElementById("statusMode").innerHTML =
    "Default";

    clearAnalysisShapes();

    viewer.removeAllSurfaces();

    applyCurrentView();


    document.getElementById("atomInfo").innerHTML =
    "Move mouse over atom";


    viewer.render();


}

function getLigandCenter(){

    let ligandAtoms = getLigandAtoms();

    if(ligandAtoms.length == 0){
        return null;
    }

    let x = 0;
    let y = 0;
    let z = 0;

    ligandAtoms.forEach(function(atom){

        x += atom.x;
        y += atom.y;
        z += atom.z;

    });

    return {

        x: x / ligandAtoms.length,
        y: y / ligandAtoms.length,
        z: z / ligandAtoms.length

    };

}

/****************************************
 * Binding Pocket Analysis
 ****************************************/

function findBindingPocket(){

    let model = viewer.getModel();

    if(!model){
        return [];
    }

    // Get ligand atoms using the unified selection helper
    let ligandAtoms = getLigandAtoms();

    if(ligandAtoms.length === 0){
        return [];
    }

    // Get all atoms in the current structure
    let atoms = model.selectedAtoms({});

    let pocketResidues = new Map();

    atoms.forEach(function(atom){

        // Ignore non-protein atoms
        if(atom.hetflag){
            return;
        }

        let minDistanceSquared = Infinity;

        // Find the nearest ligand atom
        ligandAtoms.forEach(function(ligandAtom){

            let dx = atom.x - ligandAtom.x;
            let dy = atom.y - ligandAtom.y;
            let dz = atom.z - ligandAtom.z;

            let distanceSquared =
                dx * dx +
                dy * dy +
                dz * dz;

            if(distanceSquared < minDistanceSquared){
                minDistanceSquared = distanceSquared;
            }

        });

        // Only include atoms within 5 Angstroms
        if(minDistanceSquared < 25){

            let distance = Math.sqrt(minDistanceSquared);

            let key = atom.chain + "_" + atom.resi;

            if(
                !pocketResidues.has(key) ||
                distance < pocketResidues.get(key).distance
            ){

                pocketResidues.set(
                    key,
                    {
                        resn: atom.resn,
                        resi: atom.resi,
                        chain: atom.chain,
                        distance: distance
                    }
                );

            }

        }

    });

    return Array.from(pocketResidues.values());

}


function isProteinDonor(atom){

    if(!atom){
        return false;
    }

    let residue = (atom.resn || "").trim().toUpperCase();
    let atomName = (atom.atom || "").trim().toUpperCase();

    // Protein backbone nitrogen
    if(atomName === "N" && residue !== "PRO"){
        return true;
    }

    // Side-chain hydrogen-bond donor candidates
    const donorAtoms = {
        "LYS":["NZ"],
        "ARG":["NE","NH1","NH2"],
        "ASN":["ND2"],
        "GLN":["NE2"],
        "TRP":["NE1"],
        "HIS":["ND1","NE2"],
        "SER":["OG"],
        "THR":["OG1"],
        "TYR":["OH"],
        "CYS":["SG"]
    };

    return donorAtoms[residue]
        ? donorAtoms[residue].includes(atomName)
        : false;
}


/****************************************
 * Hydrogen Bond Analysis
 ****************************************/

function findHydrogenBonds(){


    let model = viewer.getModel();


    let ligandAtoms = getLigandAtoms();



    let proteinAtoms = [];


let pocket =
findBindingPocket();



pocket.forEach(function(residue){


    let atoms =
    model.selectedAtoms({

        chain:residue.chain,

        resi:residue.resi

    });



    proteinAtoms =
    proteinAtoms.concat(atoms);


});


    let bonds = [];



    ligandAtoms.forEach(function(ligandAtom){


        // HEM: only consider propionate oxygen atoms
if(ligandAtom.resn === "HEM"){
    if(!["O1A","O2A","O1D","O2D"].includes(ligandAtom.atom)){
        return;
    }
}else{
    // Other ligand residues: retain the original element filter
    if(!["N","O","S"].includes(ligandAtom.elem)){
        return;
    }
}



        proteinAtoms.forEach(function(proteinAtom){


           if(!isProteinDonor(proteinAtom)){
    return;
}



            let distance = Math.sqrt(

                Math.pow(
                    ligandAtom.x-proteinAtom.x,
                    2
                )

                +

                Math.pow(
                    ligandAtom.y-proteinAtom.y,
                    2
                )

                +

                Math.pow(
                    ligandAtom.z-proteinAtom.z,
                    2
                )

            );



            if(distance >= 2.3 && distance < 3.5){
    bonds.push({
        ligand:ligandAtom,
        protein:proteinAtom,
        distance:distance
    });
}


        });


    });



    return bonds;


}

function showBindingPocket(){

    clearAnalysisShapes();

    let ligandAtoms =
    viewer.getModel().selectedAtoms({
        hetflag:true
    });


    if(ligandAtoms.length==0){

        alert("No ligand found in this structure");

        return;

    }



    let pocket =
    findBindingPocket();

    pocket.sort(function(a,b){

    return a.distance - b.distance;

});



    if(pocket.length == 0){

        return;

    }

    document.getElementById("statusMode").innerHTML =
"Binding Pocket";



    // Background protein

    viewer.setStyle(
        {
            hetflag:false
        },
        {
            cartoon:{
                color:"lightgrey",
                opacity:0.25
            }
        }
    );



    // Ligand

    viewer.setStyle(
        {
            hetflag:true
        },
        {
            stick:{
                radius:0.25,
                color:"orange"
            }
        }
    );



    // Binding residues

    pocket.forEach(function(residue){


        viewer.setStyle(

            {
                chain:residue.chain,
                resi:residue.resi
            },

            {
                stick:{
                    radius:0.18,
                    color:"yellow"
                }
            }

        );


    });

    let pocketText =
"<h3>Binding Pocket</h3>" +
"Residues: " +
pocket.length +
"<br><br>";


pocket.forEach(function(residue){


    pocketText +=

    residue.resn +

    residue.resi +

    " : " +

    residue.distance.toFixed(2) +

    " Å<br>";


});


document.getElementById("atomInfo").innerHTML =
pocketText;



    viewer.render();


}

function showHydrogenBonds(){

    clearAnalysisShapes();

    let ligandAtoms =
    viewer.getModel().selectedAtoms({
        hetflag:true
    });


    if(ligandAtoms.length==0){

        alert("No ligand found in this structure");

        return;

    }



    let bonds =
    findHydrogenBonds();



    if(bonds.length == 0){

        return;

    }

    document.getElementById("statusMode").innerHTML =
    "Hydrogen Bonds";



    bonds.forEach(function(bond){

    let shape = viewer.addCylinder({

        start:{
            x:bond.ligand.x,
            y:bond.ligand.y,
            z:bond.ligand.z
        },

        end:{
            x:bond.protein.x,
            y:bond.protein.y,
            z:bond.protein.z
        },

        radius:0.04,

        color:"blue"

    });

    analysisShapes.push(shape);

});

let bondText =

"<h3>Hydrogen Bonds</h3>" +

"Count: " +

bonds.length +

"<br><br>";



bonds.forEach(function(bond){


    bondText +=

    bond.ligand.atom +

    " (" +

    bond.ligand.resn +

    ")" +

    "<br>" +

    " ↕ " +

    "<br>" +

    bond.protein.atom +

    " (" +

    bond.protein.resn +

    bond.protein.resi +

    ")" +

    "<br>" +

    "Distance: " +

    bond.distance.toFixed(2) +

    " Å" +

    "<br><br>";



});



document.getElementById("atomInfo").innerHTML =

bondText;


    viewer.render();


}

/****************************************
 * Viewer Utility
 ****************************************/

function changeBackground(type){


    if(type=="white"){

        viewer.setBackgroundColor(
            "white"
        );

    }


    else if(type=="black"){

        viewer.setBackgroundColor(
            "black"
        );

    }


    else if(type=="gradient"){

        viewer.setBackgroundColor(
            "black",
            0
        );

    }


    viewer.render();

}

function startRotate(){

    viewer.spin("y");

}

function stopRotate(){

    viewer.spin(false);

}



// 页面第一次打开默认加载1YCR

loadMolecule();

window.addEventListener(
    "resize",
    function(){

        viewer.resize();

        viewer.render();

    }
);