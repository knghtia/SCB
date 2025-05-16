var scanOut = document.getElementById("scanOut");
var html5QrcodeScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 });
var button = document.getElementById("button");
var canvas = document.getElementById("qrCanvas");

var wrapper = document.getElementById("wrapper");

var hasScanned = false;
var input = document.getElementById("keypadText");

var canvas = document.createElement("canvas");

const sleep = ms => new Promise(r => setTimeout(r, ms));



function onScanSuccess(decodedText, decodedResult) {
    // Handle on success condition with the decoded text or result.
    console.log("Scan result: ${decodedText}", decodedResult);
    
    html5QrcodeScanner.clear();

    var code = Math.floor(1000 + Math.random() * 9000);
    

    var output = "https://smart-courier-box.vercel.app/p?email=" + decodedText + "&code=" + code;
    canvas.style = "left: 35%; top: 35%; position: absolute;"; // how do i center  this
    canvas.id = "qrCanvas";

    wrapper.appendChild(canvas);

    QRCode.toCanvas(canvas, output, function (error) {
        if (error) console.error(error)
        console.log('success!');
    })

}

function onScanError(errorMessage){

    console.log("Scan Error: " + errorMessage);

}

function buttonClick(){

    button.style.backgroundColor = "black";
    
    if(!hasScanned) {
        html5QrcodeScanner.render(onScanSuccess, onScanError);
        hasScanned = true;
    }
    else {
        canvas.remove();
        html5QrcodeScanner.clear();
        hasScanned = false;
    }

    sleep(100).then(() => {
        button.style.backgroundColor = "white";
    });

}