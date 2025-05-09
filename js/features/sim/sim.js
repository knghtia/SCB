var scanOut = document.getElementById("scanOut");
var html5QrcodeScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 });

function onScanSuccess(decodedText, decodedResult) {
    // Handle on success condition with the decoded text or result.
    console.log("Scan result: ${decodedText}", decodedResult);
    scanOut.textContent = "Scan result: " + decodedResult;

    html5QrcodeScanner.clear();

}

function onScanError(errorMessage){

    console.log("Scan Error: " + errorMessage);

}

html5QrcodeScanner.render(onScanSuccess, onScanError);