class PostcodeService {
    constructor() {
        this.db = null;
        this.postcodesCollection = null;
        this.initPromise = this.init();
    }

    async init() {
        try {
            // Get Firebase config from server
            const configResponse = await fetch('/api/firebase-config');
            const firebaseConfig = await configResponse.json();
            
            // Initialize Firebase (client SDK)
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
            }
            
            this.db = firebase.firestore();
            this.postcodesCollection = this.db.collection('postcodes');
        } catch (error) {
            console.error('Failed to initialize PostcodeService:', error);
        }
    }

    async ensureInitialized() {
        await this.initPromise;
        if (!this.db) {
            throw new Error('PostcodeService not properly initialized');
        }
    }

    async searchPostcodes(searchTerm, limitCount = 10) {
        await this.ensureInitialized();
        
        if (!searchTerm || searchTerm.length < 2) return [];

        const searchLower = searchTerm.toLowerCase();
        
        try {
            // Search by postcode (exact match or starts with)
            const postcodeQuery = this.postcodesCollection
                .where('postcode', '>=', searchTerm)
                .where('postcode', '<=', searchTerm + '\uf8ff')
                .orderBy('postcode')
                .limit(limitCount);

            // Search by suburb/city (array-contains for searchTerms)
            const textQuery = this.postcodesCollection
                .where('searchTerms', 'array-contains', searchLower)
                .limit(limitCount);

            const [postcodeResults, textResults] = await Promise.all([
                postcodeQuery.get(),
                textQuery.get()
            ]);

            // Combine and deduplicate results
            const resultsMap = new Map();
            
            postcodeResults.docs.forEach(doc => {
                resultsMap.set(doc.id, { id: doc.id, ...doc.data() });
            });
            
            textResults.docs.forEach(doc => {
                resultsMap.set(doc.id, { id: doc.id, ...doc.data() });
            });

            return Array.from(resultsMap.values()).slice(0, limitCount);
        } catch (error) {
            console.error('Error searching postcodes:', error);
            return [];
        }
    }

    async getPostcodeDetails(postcodeValue) {
        await this.ensureInitialized();
        
        try {
            const snapshot = await this.postcodesCollection
                .where('postcode', '==', postcodeValue)
                .get();
            
            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting postcode details:', error);
            return [];
        }
    }
}

// Create singleton instance
window.postcodeService = new PostcodeService();
