
        document.addEventListener('DOMContentLoaded', () => {
            const dropZone = document.getElementById('drop-zone');
            const fileInput = document.getElementById('file-input');
            const analyzeButton = document.getElementById('analyze-button');
            const imagePreviewContainer = document.getElementById('image-preview-container');
            const imagePreview = document.getElementById('image-preview');
            
            const initialMessage = document.getElementById('initial-message');
            const loadingSpinner = document.getElementById('loading-spinner');
            const errorMessage = document.getElementById('error-message');
            const errorText = document.getElementById('error-text');
            const resultsContent = document.getElementById('results-content');
            const ingredientsList = document.getElementById('ingredients-list');
            const recipesList = document.getElementById('recipes-list');

            let imageBase64 = null;

            // --- Drag and Drop Logic ---
            dropZone.addEventListener('click', () => fileInput.click());
            dropZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropZone.classList.add('drop-zone--over');
            });
            ['dragleave', 'dragend'].forEach(type => {
                dropZone.addEventListener(type, () => dropZone.classList.remove('drop-zone--over'));
            });
            dropZone.addEventListener('drop', (e) => {
                e.preventDefault();
                if (e.dataTransfer.files.length) {
                    const file = e.dataTransfer.files[0];
                    if (file.type.startsWith('image/')) {
                        fileInput.files = e.dataTransfer.files;
                        handleFile(file);
                    }
                }
                dropZone.classList.remove('drop-zone--over');
            });

            fileInput.addEventListener('change', () => {
                if (fileInput.files.length) {
                    handleFile(fileInput.files[0]);
                }
            });

            function handleFile(file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    imagePreview.src = e.target.result;
                    imageBase64 = e.target.result.split(',')[1]; // Get base64 part
                    imagePreviewContainer.classList.remove('hidden');
                    analyzeButton.disabled = false;
                    resetResultsState();
                };
                reader.readAsDataURL(file);
            }

            function resetResultsState() {
                initialMessage.classList.remove('hidden');
                loadingSpinner.classList.add('hidden');
                errorMessage.classList.add('hidden');
                resultsContent.classList.add('hidden');
                ingredientsList.innerHTML = '';
                recipesList.innerHTML = '';
            }
            
            analyzeButton.addEventListener('click', async () => {
                if (!imageBase64) {
                    showError('Please select an image first.');
                    return;
                }
                await analyzeImageAndGetRecipes(imageBase64);
            });
            
            function showError(message) {
                initialMessage.classList.add('hidden');
                loadingSpinner.classList.add('hidden');
                resultsContent.classList.add('hidden');
                errorMessage.classList.remove('hidden');
                errorText.textContent = message;
            }

            // --- Gemini API Logic ---
            async function analyzeImageAndGetRecipes(base64ImageData) {
                const apiKey = "AIzaSyBEK8l2RNV1d73OqSRI1RHocpiKG3yqr9I"; // API key is handled by the execution environment.

                // Set loading state
                initialMessage.classList.add('hidden');
                errorMessage.classList.add('hidden');
                resultsContent.classList.add('hidden');
                loadingSpinner.classList.remove('hidden');
                analyzeButton.disabled = true;

                const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

                const prompt = `Analyze this image of food ingredients. First, identify all the food ingredients visible and list them. Second, based on these ingredients, suggest 2-3 simple recipes. For each recipe, provide a name, a brief description, a list of all required ingredients (including those not in the photo), and step-by-step instructions. Format the entire output as a single, valid JSON object according to the provided schema.`;

                const payload = {
                    contents: [
                        {
                            parts: [
                                { text: prompt },
                                {
                                    inlineData: {
                                        mimeType: "image/jpeg",
                                        data: base64ImageData
                                    }
                                }
                            ]
                        }
                    ],
                    generationConfig: {
                        responseMimeType: "application/json",
                        responseSchema: {
                            type: "OBJECT",
                            properties: {
                                detectedIngredients: {
                                    type: "ARRAY",
                                    items: { type: "STRING" }
                                },
                                recipeSuggestions: {
                                    type: "ARRAY",
                                    items: {
                                        type: "OBJECT",
                                        properties: {
                                            name: { type: "STRING" },
                                            description: { type: "STRING" },
                                            ingredients: { type: "ARRAY", items: { "type": "STRING" } },
                                            instructions: { type: "ARRAY", items: { "type": "STRING" } }
                                        },
                                        required: ["name", "description", "ingredients", "instructions"]
                                    }
                                }
                            },
                             required: ["detectedIngredients", "recipeSuggestions"]
                        }
                    }
                };
                
                try {
                    const response = await fetch(apiUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });

                    if (!response.ok) {
                        const errorBody = await response.json();
                        throw new Error(`API Error: ${response.status} ${response.statusText}. Details: ${JSON.stringify(errorBody)}`);
                    }

                    const result = await response.json();
                    
                    if (!result.candidates || result.candidates.length === 0 || !result.candidates[0].content || !result.candidates[0].content.parts || result.candidates[0].content.parts.length === 0) {
                        const blockReason = result?.promptFeedback?.blockReason;
                        if (blockReason) {
                             throw new Error(`Request was blocked due to ${blockReason}. Please try a different image.`);
                        }
                        throw new Error("Invalid or empty response from the API.");
                    }

                    const textPart = result.candidates[0].content.parts[0].text;
                    if (!textPart) {
                        throw new Error("API returned an empty text response.");
                    }
                    
                    const parsedData = JSON.parse(textPart);
                    displayResults(parsedData);

                } catch (error) {
                    console.error("Error calling Gemini API:", error);
                    showError(error.message || "Failed to analyze the image. Please check the console for details or try a different image.");
                } finally {
                    loadingSpinner.classList.add('hidden');
                    analyzeButton.disabled = false;
                }
            }

            function displayResults(data) {
                loadingSpinner.classList.add('hidden');
                initialMessage.classList.add('hidden');
                
                // Display Ingredients
                ingredientsList.innerHTML = '';
                if (data.detectedIngredients && data.detectedIngredients.length > 0) {
                    data.detectedIngredients.forEach(ingredient => {
                        const ingredientTag = document.createElement('span');
                        ingredientTag.className = 'bg-sky-200 text-sky-800 text-sm font-medium px-3 py-1 rounded-full';
                        ingredientTag.textContent = ingredient;
                        ingredientsList.appendChild(ingredientTag);
                    });
                } else {
                    ingredientsList.innerHTML = '<p class="text-slate-500">No ingredients detected.</p>';
                }

                // Display Recipes
                recipesList.innerHTML = '';
                if (data.recipeSuggestions && data.recipeSuggestions.length > 0) {
                    data.recipeSuggestions.forEach(recipe => {
                        const recipeCard = document.createElement('div');
                        recipeCard.className = 'recipe-card bg-white p-4 rounded-lg shadow';
                        
                        let ingredientsHtml = recipe.ingredients.map(ing => `<li>${ing}</li>`).join('');
                        let instructionsHtml = recipe.instructions.map(step => `<li class="ml-4 list-decimal">${step}</li>`).join('');

                        recipeCard.innerHTML = `
                            <h4 class="text-lg font-bold text-sky-700">${recipe.name}</h4>
                            <p class="text-sm text-slate-600 mt-1 mb-3">${recipe.description}</p>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                <div>
                                    <h5 class="font-semibold mb-1">Ingredients:</h5>
                                    <ul class="space-y-1 pl-4 list-disc text-slate-500">${ingredientsHtml}</ul>
                                </div>
                                <div>
                                    <h5 class="font-semibold mb-1">Instructions:</h5>
                                    <ol class="space-y-1 text-slate-500">${instructionsHtml}</ol>
                                </div>
                            </div>
                        `;
                        recipesList.appendChild(recipeCard);
                    });
                } else {
                     recipesList.innerHTML = '<p class="text-slate-500">No recipes could be generated.</p>';
                }
                
                resultsContent.classList.remove('hidden');
            }
        });
