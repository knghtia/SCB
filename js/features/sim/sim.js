var scanOut = document.getElementById("scanOut");
var html5QrcodeScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 });

var sim1 = true;
var sim2 = false;

var input = document.getElementById("keypadText");

html5QrcodeScanner.render(onScanSuccess, onScanError);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function onScanSuccess(decodedText, decodedResult) {
    // Handle on success condition with the decoded text or result.
    console.log("Scan result: ${decodedText}", decodedResult);
    
    if(scanOut.textContent == "") scanOut.textContent = decodedText;
    else if(scanOut.textContent == decodedText){
        alert("Correct");
        html5QrcodeScanner.clear();
    }

    if(sim1 == true) html5QrcodeScanner.clear();
    else if(sim2 == true){

        html5QrcodeScanner.pause(true);
        sleep(2000).then(() => {
            html5QrcodeScanner.resume();
        });
        
    }

}

function onScanError(errorMessage){

    console.log("Scan Error: " + errorMessage);

}

function setSim1True() { 
    sim1 = true 
    sim2 = false

    var keypad = document.getElementById("keypad").style.display = "grid";
};

function setSim2True() {
    sim1 = false
    sim2 = true

    var keypad = document.getElementById("keypad").style.display = "none";
}

function handleKeyPress(key){

    input.textContent += key;

}

function handleEnter(){
    console.log("Input: " + input.textContent);
    console.log("ScanOut: " + scanOut.textContent);

    if(input.textContent == scanOut.textContent){
        alert("Correct");
    }

}

function handleClear(){
    input.textContent = "";
}