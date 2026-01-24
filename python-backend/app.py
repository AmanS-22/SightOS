@app.route('/api/analyze/question', methods=['POST'])
def analyze_question():
    try:
        data = request.json
        screenshot = data.get('screenshot', '')
        question = data.get('question', '')
        
        if not screenshot or not question:
            return jsonify({'error': 'Missing screenshot or question'}), 400
        
        # Analyze the screenshot with the question
        prompt = f"""
        The user is asking: "{question}"
        
        Analyze their screen content and provide a helpful answer.
        Be specific about what you see on screen.
        
        If it's code, explain it or suggest improvements.
        If it's an error, explain the error and how to fix it.
        If it's a document, answer based on the content.
        
        Provide clear, actionable advice.
        """
        
        analysis = analyze_with_gemini(screenshot, prompt)
        
        return jsonify({
            'answer': analysis,
            'question': question,
            'timestamp': datetime.now().isoformat(),
            'ai_used': 'Gemini API',
            'confidence': 0.9
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500