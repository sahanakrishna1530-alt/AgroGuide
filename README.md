# 🌱 AgroGuide – Smart Crop Recommendation System

**Project No. 7: Basic Crop Recommendation System**

AgroGuide is an interactive 3D web application that recommends suitable crops based on four agricultural inputs: **soil type, season, rainfall, and water availability**.

It evaluates crop suitability and displays the top three recommendations along with their match percentage, reasons, growing duration, and cultivation tips.

AgroGuide supports **English, Kannada, and Hindi**, with a voice read-aloud feature to make the results more accessible to farmers.

🌐 **Live Website:** [Visit AgroGuide](https://sahanakrishna1530-alt.github.io/AgroGuide/)

📂 **GitHub Repository:** [AgroGuide on GitHub](https://github.com/sahanakrishna1530-alt/AgroGuide)

---

## ✨ Features

- **Smart Crop Recommendations:** Recommends suitable crops using soil type, season, rainfall, and water availability.
- **Top 3 Recommendations:** Displays the three highest-scoring crops with match percentages, reasons, growing duration, and cultivation tips.
- **Interactive 3D Hero:** Uses a real landscape photograph with a depth map, mouse parallax, mist, and floating particles.
- **Animated Crop Field:** Displays foreground crop growth row by row based on the recommended crop.
- **Seasonal Environment:** Changes the sky and visual atmosphere according to the selected season.
- **Multilingual Support:** Switches between English, ಕನ್ನಡ, and हिन्दी.
- **Language Preference:** Remembers the user's selected language.
- **Voice Read-Aloud:** Uses the browser SpeechSynthesis API to read recommendation results aloud.
- **Responsive Design:** Provides a user-friendly experience on desktop and mobile devices.

## 🌾 Input Parameters

| Parameter | Available Options |
|---|---|
| Soil Type | Alluvial, Black, Red, Laterite, Sandy, Clay Loam |
| Season | Kharif, Rabi, Zaid |
| Rainfall | 200–2500 mm |
| Water Availability | Low, Medium, High |

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive layout |
| JavaScript | Recommendation logic and interactions |
| Three.js | Interactive 3D environment using WebGL |
| SpeechSynthesis API | Voice read-aloud functionality |
| Git & GitHub | Version control and project hosting |
| GitHub Pages | Website deployment |

## 📁 Project Structure

```text
AgroGuide/
│
├── index.html
│
├── style.css
│
├── script.js
│
├── translations.js
│
├── assets/
│   ├── landscape.jpg
│   └── depth.png
│
└── README.md
```

### File Description

- `index.html` – Main website structure.
- `style.css` – Website styling, animations, and responsive design.
- `script.js` – Crop data, recommendation scoring logic, and 3D scene.
- `translations.js` – English, Kannada, and Hindi translations.
- `assets/landscape.jpg` – Background landscape photograph.
- `assets/depth.png` – Depth map used for the 3D parallax effect.
- `README.md` – Project documentation.

## ⚙️ How It Works

Each crop is stored in an array in `script.js`, containing its suitable soil types, seasons, rainfall range, water requirements, growing duration, and cultivation tips.

The recommendation system evaluates every crop using a weighted scoring approach.

### Crop Suitability Scoring

| Factor | Marks |
|---|---:|
| Soil Type Compatibility | 30 |
| Seasonal Compatibility | 30 |
| Rainfall Suitability | 25 |
| Water Availability Fit | 15 |
| **Total** | **100** |

The system calculates a suitability score out of 100 for each crop and displays the three highest-scoring recommendations.

### Supported Crops

1. Rice
2. Wheat
3. Maize
4. Cotton
5. Sugarcane
6. Groundnut
7. Ragi (Finger Millet)
8. Chickpea
9. Soybean
10. Watermelon

### Multilingual Implementation

Crop and input options use internal IDs, while their display text is translated separately.

This allows the same agricultural inputs to produce consistent recommendation results across English, Kannada, and Hindi.

To add a new crop, add its entry to the crop array in `script.js` and its translated name, reasons, and tips to `translations.js`.

## 🚀 How to Run Locally

Follow these steps to run AgroGuide on your computer.

**1. Clone the repository**

```bash
git clone https://github.com/sahanakrishna1530-alt/AgroGuide.git
```

**2. Open the project folder**

```bash
cd AgroGuide
```

**3. Open the folder in Visual Studio Code.**

**4. Install the Live Server extension** if it is not already installed.

**5. Right-click `index.html` and select Open with Live Server.**

### Alternative: Python HTTP Server

Run the following command inside the project folder:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

> **Important:** Do not open `index.html` by double-clicking it. Browsers may block loading images as 3D textures from the `file://` protocol. Use a local development server instead.

### Requirements

- A modern browser such as Google Chrome, Microsoft Edge, or Firefox.
- WebGL support.
- Internet connection for externally loaded Three.js and font resources.

## 🌐 Deployment

AgroGuide is deployed using **GitHub Pages**.

The website is publicly accessible through:

https://sahanakrishna1530-alt.github.io/AgroGuide/

The project source code is maintained in the GitHub repository. Updates pushed to the configured `main` branch can be published through GitHub Pages.

## ⚠️ Limitations

- Uses rule-based recommendations with fixed, approximate crop data.
- Does not learn from real farm data.
- Does not currently include live weather, soil test results, location, or market price inputs.
- The 3D background creates depth from a single photograph; it is not a complete 3D farm model.
- Translations should be reviewed by native speakers.
- Kannada voice availability depends on the voices installed on the user's device.
- Recommendations are intended as a starting point. Farmers should consult their local agriculture office before sowing.

## 🔮 Future Scope

- Integration of a machine-learning model trained on a public crop recommendation dataset.
- Live weather integration and automatic location detection.
- Fertilizer recommendations.
- Pest and disease advisory features.
- Market prices and expected profit estimation.
- Support for additional crops and regional languages.

## 🙏 Credits

- **3D Library:** [Three.js](https://threejs.org/)
- **Fonts:** [Google Fonts](https://fonts.google.com/)
- **Landscape Photograph:** Add the original photo title, author, source link, and licence information here.

## 👩‍💻 Author

**Sahana HC**

Computer Science and Engineering Student

Cambridge Institute of Technology, KR Puram, Bengaluru

---

⭐ If you find this project interesting, consider giving the repository a star!

**Built with curiosity, creativity, and a passion for technology. 🌱**
