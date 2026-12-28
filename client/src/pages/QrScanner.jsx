import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./QrScanner.css";

function QrScanner() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const detectorRef = useRef(null);
  const intervalRef = useRef(null);
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();

  const [status, setStatus] = useState("Starting the camera…");
  const [error, setError] = useState("");

  const stopScanner = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const handleScanSuccess = useCallback((value) => {
    stopScanner();
    
    if (!isLoggedIn) {
      sessionStorage.setItem("pendingMapRedirect", value);
      navigate("/signin");
    } else {
      navigate(`/event/${value}`);
    }
  }, [navigate, stopScanner, isLoggedIn]);

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setError("");
    setStatus("Reading the photo…");

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "dontInvert",
        });
        
        if (code) {
          handleScanSuccess(code.data);
        } else {
          setError("No QR code was found in this photo. Try a clearer one.");
          setStatus("Scan failed.");
        }
      };
      img.onerror = () => {
        setError("This photo could not be opened. Try another one.");
        setStatus("Error.");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  const startScanner = useCallback(async () => {
    stopScanner();
    setError("");
    setStatus("Allow the camera when your browser asks.");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });

      streamRef.current = stream;

      if (!videoRef.current) return;

      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      if ("BarcodeDetector" in window) {
        detectorRef.current = new window.BarcodeDetector({ formats: ["qr_code"] });
        setStatus("Looking for a code…");

        intervalRef.current = setInterval(async () => {
          if (!videoRef.current || !canvasRef.current || !detectorRef.current) return;
          const video = videoRef.current;

          if (video.readyState !== 4) return;

          const canvas = canvasRef.current;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const foundCodes = await detectorRef.current.detect(canvas);
          if (foundCodes.length > 0) {
            const value = foundCodes[0].rawValue || "QR detected";
            handleScanSuccess(value);
          }
        }, 300);
      } else {
        setStatus("Looking for a code…");
        
        intervalRef.current = setInterval(() => {
          if (!videoRef.current || !canvasRef.current) return;
          const video = videoRef.current;

          if (video.readyState !== 4) return;

          const canvas = canvasRef.current;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "dontInvert",
          });

          if (code) {
            handleScanSuccess(code.data);
          }
        }, 300);
      }
    } catch (scanError) {
      setError("The camera could not be opened. Allow it in your browser settings and restart it, or use a photo.");
      setStatus("Scanner unavailable.");
      console.error(scanError);
    }
  }, [stopScanner, handleScanSuccess]);

  useEffect(() => {
    startScanner();

    return () => {
      stopScanner();
    };
  }, [startScanner, stopScanner]);

  return (
    <main className="page is-narrow qr-page">
      <h1>Scan a QR code</h1>
      <p>Point your camera at an event’s code to open the event and its map.</p>

      <div className="qr-view">
        <video ref={videoRef} muted playsInline />
        <canvas ref={canvasRef} hidden />
        <div className="qr-corners" aria-hidden="true" />
      </div>

      {error ? <p className="notice is-error" role="alert">{error}</p> : <p className="notice" role="status">{status}</p>}

      <div className="row">
        <label className="btn is-primary qr-upload">
          Use a photo instead
          <input type="file" accept="image/*" onChange={handleFileUpload} />
        </label>
        <button type="button" onClick={startScanner} className="btn">Restart camera</button>
        <button type="button" onClick={() => { stopScanner(); setStatus("The camera is off."); }} className="btn">Turn camera off</button>
      </div>
    </main>
  );
}

export default QrScanner;
