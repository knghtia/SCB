class PostcodeSelector {
    constructor(inputElement, options = {}) {
        this.input = inputElement;
        this.options = {
            onSelect: options.onSelect || (() => {}),
            placeholder: options.placeholder || 'Start typing postcode, suburb, or city...',
            minLength: options.minLength || 2
        };
        
        this.dropdown = null;
        this.isLoading = false;
        this.init();
    }

    init() {
        this.input.placeholder = this.options.placeholder;
        this.setupEventListeners();
        this.createDropdownContainer();
    }

    setupEventListeners() {
        let debounceTimer;
        
        this.input.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                this.handleInput(e.target.value);
            }, 300);
        });

        this.input.addEventListener('blur', () => {
            setTimeout(() => this.hideDropdown(), 150);
        });

        this.input.addEventListener('focus', () => {
            if (this.input.value.length >= this.options.minLength) {
                this.handleInput(this.input.value);
            }
        });
    }

    createDropdownContainer() {
        this.dropdown = document.createElement('div');
        this.dropdown.className = 'postcode-dropdown';
        this.dropdown.style.cssText = `
            position: absolute;
            background: white;
            border: 1px solid #ddd;
            border-radius: 4px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            max-height: 300px;
            overflow-y: auto;
            z-index: 1000;
            width: 100%;
            display: none;
            margin-top: 2px;
        `;
        
        this.input.parentNode.style.position = 'relative';
        this.input.parentNode.appendChild(this.dropdown);
    }

    async handleInput(value) {
        if (value.length < this.options.minLength) {
            this.hideDropdown();
            return;
        }

        this.showLoading();
        
        try {
            const postcodes = await window.postcodeService.searchPostcodes(value, 10);
            this.displayResults(postcodes);
        } catch (error) {
            console.error('Error searching postcodes:', error);
            this.hideDropdown();
        }
    }

    showLoading() {
        this.dropdown.innerHTML = '<div style="padding: 12px; text-align: center; color: #666;">Loading...</div>';
        this.dropdown.style.display = 'block';
    }

    displayResults(postcodes) {
        if (postcodes.length === 0) {
            this.dropdown.innerHTML = '<div style="padding: 12px; text-align: center; color: #666;">No postcodes found</div>';
            this.dropdown.style.display = 'block';
            return;
        }

        this.dropdown.innerHTML = '';
        
        postcodes.forEach(postcode => {
            const item = document.createElement('div');
            item.className = 'postcode-item';
            item.style.cssText = `
                padding: 12px;
                cursor: pointer;
                border-bottom: 1px solid #f0f0f0;
                transition: background-color 0.2s;
            `;
            
            item.innerHTML = `
                <div style="font-weight: bold; color: #333;">${postcode.postcode}</div>
                <div style="color: #666; font-size: 0.9em;">${postcode.suburb}, ${postcode.city}</div>
            `;
            
            item.addEventListener('mouseenter', () => {
                item.style.backgroundColor = '#f8f9fa';
            });
            
            item.addEventListener('mouseleave', () => {
                item.style.backgroundColor = 'white';
            });
            
            item.addEventListener('click', () => {
                this.selectPostcode(postcode);
            });

            this.dropdown.appendChild(item);
        });

        this.dropdown.style.display = 'block';
    }

    selectPostcode(postcode) {
        this.input.value = postcode.postcode;
        this.hideDropdown();
        this.options.onSelect(postcode);
    }

    hideDropdown() {
        if (this.dropdown) {
            this.dropdown.style.display = 'none';
        }
    }

    destroy() {
        if (this.dropdown && this.dropdown.parentNode) {
            this.dropdown.parentNode.removeChild(this.dropdown);
        }
    }
}

window.PostcodeSelector = PostcodeSelector;
